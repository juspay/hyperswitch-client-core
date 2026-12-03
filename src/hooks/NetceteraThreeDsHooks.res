open ExternalThreeDsTypes
open ThreeDsUtils
open SdkStatusMessages
let isInitialisedPromiseRef = ref(None)

let initialisedNetceteraOnce = (~netceteraSDKApiKey, ~sdkEnvironment) => {
  switch isInitialisedPromiseRef.contents {
  | Some(promiseVal) => promiseVal
  | None => {
      let promiseVal = Promise.make((resolve, _reject) => {
        Netcetera3dsModule.initialiseNetceteraSDK(
          netceteraSDKApiKey,
          sdkEnvironment->sdkEnvironmentToStrMapper,
          status => resolve(status),
        )
      })->Promise.then(status => {
        /* Only a successful start is kept for the life of the runtime. A failed one (an empty key
           from a surface that was given none, for example) is forgotten, so the next 3DS attempt,
           possibly from a surface that has the key, starts the SDK again. */
        if !(status->isStatusSuccess) {
          isInitialisedPromiseRef := None
        }
        Promise.resolve(status)
      })

      isInitialisedPromiseRef := Some(promiseVal)
      promiseVal
    }
  }
}

let useInitNetcetera = () => {
  let logger = LoggerHook.useLoggerHook()
  (~netceteraSDKApiKey, ~sdkEnvironment: GlobalVars.envType) => {
    initialisedNetceteraOnce(~netceteraSDKApiKey, ~sdkEnvironment)
    ->Promise.then(promiseVal => {
      logger(
        ~logType=INFO,
        ~value=promiseVal->JSON.stringifyAny->Option.getOr(""),
        ~category=USER_EVENT,
        ~eventName=NETCETERA_SDK,
        (),
      )
      Promise.resolve(promiseVal)
    })
    ->ignore
  }
}

type postAReqParamsGenerationDecision = RetrieveAgain | Make3DsCall(ExternalThreeDsTypes.aReqParams)
type threeDsAuthCallDecision =
  | GenerateChallenge({challengeParams: ExternalThreeDsTypes.authCallResponse})
  | FrictionlessFlow

let useExternalThreeDs = () => {
  let logger = LoggerHook.useLoggerHook()
  let apiLogWrapper = LoggerHook.useApiLogWrapper()
  let (_, setLoading) = React.useContext(LoadingContext.loadingContext)

  (
    ~baseUrl,
    ~appId,
    ~netceteraSDKApiKey,
    ~clientSecret,
    ~publishableKey,
    ~sdkAuthorization="",
    ~nextAction,
    ~sdkEnvironment: GlobalVars.envType,
    ~retrievePayment: (Types.retrieve, string, string, ~isForceSync: bool=?) => promise<Js.Json.t>,
    /* The payment's status as retrieved (succeeded, settling, or cancelled), and the message. */
    ~onSuccess: (~status: string, string) => unit,
    ~onFailure: string => unit,
  ) => {
    let threeDsData =
      nextAction->ThreeDsUtils.getThreeDsNextActionObj->ThreeDsUtils.getThreeDsDataObj

    let rec shortPollExternalThreeDsAuthStatus = (
      ~pollConfig: PaymentConfirmTypes.pollConfig,
      ~pollCount,
      ~onPollCompletion: (~isFinalRetrieve: bool=?) => unit,
    ) => {
      if pollCount >= pollConfig.frequency {
        onPollCompletion()
      } else {
        setLoading(ProcessingPayments)
        let uri = `${baseUrl}/poll/status/${pollConfig.pollId}`
        apiLogWrapper(
          ~logType=INFO,
          ~eventName=POLL_STATUS_CALL_INIT,
          ~url=uri,
          ~statusCode="",
          ~apiLogType=Request,
          ~data=JSON.Encode.null,
          (),
        )

        let logInfo = (~statusCode, ~apiLogType, ~data) => {
          apiLogWrapper(
            ~logType=INFO,
            ~eventName=POLL_STATUS_CALL,
            ~url=uri,
            ~statusCode,
            ~apiLogType,
            ~data,
            (),
          )
        }
        let logError = (~statusCode, ~apiLogType, ~data) => {
          apiLogWrapper(
            ~logType=ERROR,
            ~eventName=POLL_STATUS_CALL,
            ~url=uri,
            ~statusCode,
            ~apiLogType,
            ~data,
            (),
          )
        }

        let headers = getAuthCallHeaders(~publishableKey, ~sdkAuthorization, ())
        APIUtils.fetchApi(~uri, ~headers, ~method_=#GET)
        ->Promise.then(data => {
          let statusCode = data->Fetch.Response.status->string_of_int
          if statusCode->String.charAt(0) === "2" {
            data
            ->Fetch.Response.json
            ->Promise.then(res => {
              let pollResponse =
                res
                ->Utils.getDictFromJson
                ->ExternalThreeDsTypes.pollResponseItemToObjMapper

              let logData =
                [
                  ("url", uri->JSON.Encode.string),
                  ("statusCode", statusCode->JSON.Encode.string),
                  ("response", pollResponse.status->JSON.Encode.string),
                ]
                ->Dict.fromArray
                ->JSON.Encode.object
              logInfo(~statusCode, ~apiLogType=Response, ~data=logData)
              if pollResponse.status === "completed" {
                Promise.resolve()
              } else {
                Promise.make(
                  (_resolve, _reject) => {
                    setTimeout(
                      () => {
                        shortPollExternalThreeDsAuthStatus(
                          ~pollConfig,
                          ~pollCount=pollCount + 1,
                          ~onPollCompletion,
                        )
                      },
                      pollConfig.delayInSecs * 1000,
                    )->ignore
                  },
                )
              }
            })
          } else {
            data
            ->Fetch.Response.json
            ->Promise.thenResolve(res => {
              logError(~statusCode, ~apiLogType=Err, ~data=res)
            })
            ->ignore
            Promise.resolve()
          }
        })
        ->Promise.catch(err => {
          logError(
            ~statusCode="504",
            ~apiLogType=NoResponse,
            ~data=err->Utils.getError(`Netcetera Error`),
          )
          Promise.resolve()
        })
        ->Promise.finally(_ => {
          onPollCompletion()
        })
        ->ignore
      }
    }

    let rec retrieveAndShowStatus = (~isFinalRetrieve=?) => {
      apiLogWrapper(
        ~logType=INFO,
        ~eventName=RETRIEVE_CALL_INIT,
        ~url=baseUrl,
        ~statusCode="",
        ~apiLogType=Request,
        ~data=JSON.Encode.null,
        (),
      )
      setLoading(ProcessingPayments)

      retrievePayment(Types.Payment, clientSecret, publishableKey)
      ->Promise.then(res => {
        if res == JSON.Encode.null {
          onFailure(retrievePaymentStatus.apiCallFailure)
        } else {
          let status = res->Utils.getDictFromJson->Utils.getString("status", "")
          let isFinalRetrieve = isFinalRetrieve->Option.getOr(true)
          switch status {
          /* A status that settles the payment's outcome is reported as it is: it went through, is
             settling (a manual-capture payment ends 3DS in requires_capture; money can already
             be captured in partially_captured_and_processing), or was cancelled. */
          | ("processing"
            | "succeeded"
            | "requires_capture"
            | "partially_captured"
            | "partially_captured_and_capturable"
            | "partially_authorized_and_requires_capture"
            | "partially_captured_and_processing"
            | "requires_merchant_action"
            | "cancelled") as status =>
            onSuccess(~status, retrievePaymentStatus.successMsg)
          | "failed" => onFailure(retrievePaymentStatus.errorMsg)
          | _ =>
            if isFinalRetrieve {
              switch status {
              /* Still waiting for the payer or a payment method: nothing was taken. */
              | "requires_customer_action"
              | "requires_payment_method"
              | "requires_confirmation"
              | "expired" =>
                onFailure(retrievePaymentStatus.errorMsg)
              /* No status (an error body) or one not known here: not a failure; the outcome
               is not known, which a card form reconciles (AllPaymentHooks, CardWidget). */
              | _ => onFailure(retrievePaymentStatus.apiCallFailure)
              }
            } else {
              shortPollExternalThreeDsAuthStatus(
                ~pollConfig=threeDsData.pollConfig,
                ~pollCount=0,
                ~onPollCompletion=retrieveAndShowStatus,
              )
            }
          }
        }->ignore
        Promise.resolve()
      })
      ->Promise.catch(_ => {
        onFailure(retrievePaymentStatus.apiCallFailure)
        Promise.resolve()
      })
      ->ignore
    }

    let hsAuthorizeCall = (~authorizeUrl) => {
      apiLogWrapper(
        ~logType=INFO,
        ~eventName=AUTHORIZE_CALL_INIT,
        ~url=authorizeUrl,
        ~statusCode="",
        ~apiLogType=Request,
        ~data=JSON.Encode.null,
        (),
      )
      let headers = switch sdkAuthorization->String.length > 0 {
      | true =>
        [("Content-Type", "application/json"), ("Authorization", sdkAuthorization)]->Dict.fromArray
      | false => [("Content-Type", "application/json")]->Dict.fromArray
      }
      APIUtils.fetchApi(~uri=authorizeUrl, ~bodyStr="", ~headers, ~method_=#POST)
      ->Promise.then(async data => {
        setLoading(ProcessingPayments)
        let statusCode = data->Fetch.Response.status->string_of_int
        if statusCode->String.charAt(0) === "2" {
          apiLogWrapper(
            ~logType=INFO,
            ~eventName=AUTHORIZE_CALL,
            ~url=authorizeUrl,
            ~statusCode,
            ~apiLogType=Response,
            ~data=JSON.Encode.null,
            (),
          )
        } else {
          await data
          ->Fetch.Response.json
          ->Promise.thenResolve(error => {
            apiLogWrapper(
              ~logType=ERROR,
              ~eventName=AUTHORIZE_CALL,
              ~url=authorizeUrl,
              ~statusCode,
              ~apiLogType=Err,
              ~data=error,
              (),
            )
          })
        }
        false
      })
      ->Promise.catch(err => {
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName=AUTHORIZE_CALL,
          ~url=authorizeUrl,
          ~statusCode="504",
          ~apiLogType=NoResponse,
          ~data=err->Utils.getError(`Netcetera Error`),
          (),
        )

        Promise.resolve(true)
      })
    }

    let sendChallengeParamsAndGenerateChallenge = (~challengeParams) => {
      let threeDSRequestorAppURL = Utils.getReturnUrl(
        ~appId,
        ~appURL=challengeParams.threeDSRequestorAppURL,
        ~useAppUrl=true,
      )
      Promise.make((resolve, reject) => {
        Netcetera3dsModule.recieveChallengeParamsFromRN(
          challengeParams.acsSignedContent,
          challengeParams.acsRefNumber,
          challengeParams.acsTransactionId,
          challengeParams.threeDSServerTransId,
          status => {
            logger(
              ~logType=INFO,
              ~value={
                "status": status.status,
                "message": status.message,
                "threeDSRequestorAppURL": threeDSRequestorAppURL,
              }
              ->JSON.stringifyAny
              ->Option.getOr(""),
              ~category=USER_EVENT,
              ~eventName=NETCETERA_SDK,
              (),
            )
            if status->isStatusSuccess {
              Netcetera3dsModule.generateChallenge(status => {
                logger(
                  ~logType=INFO,
                  ~value=status->JSON.stringifyAny->Option.getOr(""),
                  ~category=USER_EVENT,
                  ~eventName=NETCETERA_SDK,
                  (),
                )

                resolve()
              })
            } else {
              /* The final status is retrieved once, by handleNativeThreeDs's catch. */
              reject()
            }
          },
          threeDSRequestorAppURL,
        )
      })
    }

    let hsThreeDsAuthCall = (aReqParams: aReqParams) => {
      let uri = threeDsData.threeDsAuthenticationUrl
      let bodyStr = generateAuthenticationCallBody(clientSecret, ~sdkAuthorization, aReqParams)
      let headers = getAuthCallHeaders(~publishableKey, ~sdkAuthorization, ())

      apiLogWrapper(
        ~logType=INFO,
        ~eventName=AUTHENTICATION_CALL_INIT,
        ~url=uri,
        ~statusCode="",
        ~apiLogType=Request,
        ~data=JSON.Encode.null,
        (),
      )

      APIUtils.fetchApi(~uri, ~bodyStr, ~headers, ~method_=#POST)
      ->Promise.then(data => {
        let statusCode = data->Fetch.Response.status->string_of_int
        if statusCode->String.charAt(0) === "2" {
          data
          ->Fetch.Response.json
          ->Promise.thenResolve(res => {
            apiLogWrapper(
              ~logType=INFO,
              ~eventName=AUTHENTICATION_CALL,
              ~url=uri,
              ~statusCode,
              ~apiLogType=Response,
              ~data=JSON.Encode.null,
              (),
            )
            let authResponse = res->authResponseItemToObjMapper

            switch authResponse {
            | AUTH_RESPONSE(challengeParams) =>
              logger(
                ~logType=INFO,
                ~value=challengeParams.transStatus,
                ~category=USER_EVENT,
                ~eventName=DISPLAY_THREE_DS_SDK,
                (),
              )
              switch challengeParams.transStatus {
              | "C" => GenerateChallenge({challengeParams: challengeParams})
              | _ => FrictionlessFlow
              }
            | AUTH_ERROR(errObj) => {
                logger(
                  ~logType=ERROR,
                  ~value=errObj.errorMessage,
                  ~category=USER_EVENT,
                  ~eventName=DISPLAY_THREE_DS_SDK,
                  (),
                )
                FrictionlessFlow
              }
            }
          })
        } else {
          data
          ->Fetch.Response.json
          ->Promise.thenResolve(err => {
            apiLogWrapper(
              ~logType=ERROR,
              ~eventName=AUTHENTICATION_CALL,
              ~url=uri,
              ~statusCode,
              ~apiLogType=Err,
              ~data=err,
              (),
            )
            FrictionlessFlow
          })
        }
      })
      ->Promise.catch(err => {
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName=AUTHENTICATION_CALL,
          ~url=uri,
          ~statusCode="504",
          ~apiLogType=NoResponse,
          ~data=err->Utils.getError(`Netcetera Error`),
          (),
        )
        Promise.resolve(FrictionlessFlow)
      })
    }

    let startNetcetera3DSFlow = () => {
      initialisedNetceteraOnce(~netceteraSDKApiKey, ~sdkEnvironment)
      ->Promise.then(statusInfo => {
        logger(
          ~logType=INFO,
          ~value=statusInfo->JSON.stringifyAny->Option.getOr(""),
          ~category=USER_EVENT,
          ~eventName=NETCETERA_SDK,
          (),
        )

        if statusInfo->isStatusSuccess {
          Promise.make((resolve, _reject) => {
            Netcetera3dsModule.generateAReqParams(
              threeDsData.messageVersion,
              threeDsData.directoryServerId,
              (status, aReqParams) => {
                logger(
                  ~logType=INFO,
                  ~value=status->JSON.stringifyAny->Option.getOr(""),
                  ~category=USER_EVENT,
                  ~eventName=NETCETERA_SDK,
                  (),
                )
                if status->isStatusSuccess {
                  resolve(Make3DsCall(aReqParams))
                } else {
                  resolve(RetrieveAgain)
                }
              },
            )
          })
        } else {
          Promise.resolve(RetrieveAgain)
        }
      })
      ->Promise.catch(_ => Promise.resolve(RetrieveAgain))
      ->Promise.then(decision => {
        Promise.make((resolve, reject) => {
          switch decision {
          /* The final status is retrieved once, by handleNativeThreeDs's catch. */
          | RetrieveAgain => reject()
          | Make3DsCall(aReqParams) => resolve(aReqParams)
          }
        })
      })
    }

    let handleWithNetcetera = async () => {
      let isFinalRetrieve = try {
        let aReqParams = await startNetcetera3DSFlow()
        let authCallDecision = await hsThreeDsAuthCall(aReqParams)

        switch authCallDecision {
        | GenerateChallenge({challengeParams}) =>
          // setLoading(ExternalThreeDSLoading)
          await sendChallengeParamsAndGenerateChallenge(~challengeParams)
        // setLoading(ProcessingPayments)

        | FrictionlessFlow => ()
        }
        await hsAuthorizeCall(~authorizeUrl=threeDsData.threeDsAuthorizeUrl)
      } catch {
      | _ => true
      }

      retrieveAndShowStatus(~isFinalRetrieve)
    }
    /*
     * Every attempt is reported exactly once. A step that fails only throws; the catch in
     * handleWithNetcetera then retrieves the payment's status once and reports it. (Before, a failing step also retrieved
     * and reported on its own, so one attempt reported twice, and a late second report could
     * settle the merchant's next attempt.) Without the Netcetera SDK there is nothing to retrieve
     * for: that is reported once, with its own message.
     */
    let handleNativeThreeDs = async () => {
      if !Netcetera3dsModule.isAvailable {
        logger(
          ~logType=DEBUG,
          ~value="Netcetera SDK dependency not added",
          ~category=USER_EVENT,
          ~eventName=NETCETERA_SDK,
          (),
        )
        onFailure(externalThreeDsModuleStatus.errorMsg)
      } else {
        await handleWithNetcetera()
      }
    }
    handleNativeThreeDs()->ignore
  }
}
