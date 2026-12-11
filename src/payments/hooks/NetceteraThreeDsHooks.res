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
      })

      isInitialisedPromiseRef := Some(promiseVal)
      promiseVal
    }
  }
}

let useInitNetcetera = () => {
  let logger = LoggerHook.useLoggerHook()
  (~netceteraSDKApiKey, ~sdkEnvironment: Environment.envType) => {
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
  let baseConfig = ApiConfigHook.useApiConfig()

  (
    ~baseUrl,
    ~appId,
    ~netceteraSDKApiKey,
    ~clientSecret,
    ~publishableKey,
    ~sdkAuthorization="",
    ~nextAction,
    ~sdkEnvironment: Environment.envType,
    ~retrievePayment: (
      Types.retrieve,
      string,
      string,
      ~isForceSync: bool=?,
    ) => promise<ApiClient.response<PaymentConfirmTypes.intent>>,
    ~onSuccess: string => unit,
    ~onFailure: string => unit,
  ) => {
    let threeDsData =
      nextAction->ThreeDsUtils.getThreeDsNextActionObj->ThreeDsUtils.getThreeDsDataObj

    let threeDsEventName = (event: ApiEvent.t): LoggerTypes.eventName =>
      switch event {
      | PollStatus => POLL_STATUS_CALL
      | Authentication => AUTHENTICATION_CALL
      | _ => AUTHORIZE_CALL
      }

    let threeDsLogger: ApiClient.logger = (event, ~url, phase) => {
      let eventName = threeDsEventName(event)
      switch phase {
      | ApiClient.Request =>
        LoggerTypes.getApiInitEvent(eventName)->Option.forEach(initEventName =>
          apiLogWrapper(
            ~logType=INFO,
            ~eventName=initEventName,
            ~url,
            ~statusCode="",
            ~apiLogType=Request,
            ~data=JSON.Encode.null,
            (),
          )
        )
      | ApiClient.Response({statusCode, body}) =>
        apiLogWrapper(
          ~logType=INFO,
          ~eventName,
          ~url,
          ~statusCode,
          ~apiLogType=Response,
          ~data=switch event {
          | PollStatus =>
            [
              ("url", url->JSON.Encode.string),
              ("statusCode", statusCode->JSON.Encode.string),
              (
                "response",
                (
                  body->Utils.getDictFromJson->pollResponseItemToObjMapper
                ).status->JSON.Encode.string,
              ),
            ]
            ->Dict.fromArray
            ->JSON.Encode.object
          | _ => JSON.Encode.null
          },
          (),
        )
      | ApiClient.Err({statusCode, body}) =>
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName,
          ~url,
          ~statusCode,
          ~apiLogType=Err,
          ~data=body,
          (),
        )
      | ApiClient.NoResponse({error}) =>
        apiLogWrapper(
          ~logType=ERROR,
          ~eventName,
          ~url,
          ~statusCode="504",
          ~apiLogType=NoResponse,
          ~data=error,
          (),
        )
      }
    }

    let threeDsConfig: ApiClient.config = {
      ...baseConfig,
      baseUrl,
      publishableKey,
      sdkAuthorization: Some(sdkAuthorization),
      logger: Some(threeDsLogger),
    }

    let rec shortPollExternalThreeDsAuthStatus = (
      ~pollConfig: PaymentConfirmTypes.pollConfig,
      ~pollCount,
      ~onPollCompletion: (~isFinalRetrieve: bool=?) => unit,
    ) => {
      if pollCount >= pollConfig.frequency {
        onPollCompletion()
      } else {
        setLoading(ProcessingPayments)
        ApiThreeDs.pollStatus(
          threeDsConfig,
          ~pollId=pollConfig.pollId,
          ~noResponseLabel="Netcetera Error",
        )
        ->Promise.then(response => {
          switch response {
          | ApiClient.Success(pollResponse) =>
            if pollResponse.status === "completed" {
              Promise.resolve()
            } else {
              Promise.make((_resolve, _reject) => {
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
              })
            }
          | ApiClient.Failure(_) | ApiClient.NoResponse => Promise.resolve()
          }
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
        switch res->ApiPayments.statusOf {
        | None => onFailure(retrievePaymentStatus.apiCallFailure)
        | Some(status) =>
          let isFinalRetrieve = isFinalRetrieve->Option.getOr(true)
          switch status {
          | "processing" | "succeeded" => onSuccess(retrievePaymentStatus.successMsg)
          | "failed" => onFailure(retrievePaymentStatus.errorMsg)
          | _ =>
            if isFinalRetrieve {
              onFailure(retrievePaymentStatus.errorMsg)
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
      ApiThreeDs.authorize(
        threeDsConfig,
        ~url=authorizeUrl,
        ~noResponseLabel="Netcetera Error",
      )->Promise.then(response => {
        switch response {
        | ApiClient.Success(_) | ApiClient.Failure(_) =>
          setLoading(ProcessingPayments)
          Promise.resolve(false)
        | ApiClient.NoResponse => Promise.resolve(true)
        }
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
              retrieveAndShowStatus()
              reject()
            }
          },
          threeDSRequestorAppURL,
        )
      })
    }

    let hsThreeDsAuthCall = (aReqParams: aReqParams) => {
      let body = generateAuthenticationCallBody(clientSecret, ~sdkAuthorization, aReqParams)

      ApiThreeDs.authenticate(
        threeDsConfig,
        ~url=threeDsData.threeDsAuthenticationUrl,
        ~body,
        ~noResponseLabel="Netcetera Error",
      )->Promise.thenResolve(response => {
        switch response {
        | ApiClient.Success(authResponse) =>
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
        | ApiClient.Failure(_) | ApiClient.NoResponse => FrictionlessFlow
        }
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
          | RetrieveAgain =>
            retrieveAndShowStatus()
            reject()
          | Make3DsCall(aReqParams) => resolve(aReqParams)
          }
        })
      })
    }

    let checkSDKPresence = () => {
      Promise.make((resolve, reject) => {
        if !Netcetera3dsModule.isAvailable {
          logger(
            ~logType=DEBUG,
            ~value="Netcetera SDK dependency not added",
            ~category=USER_EVENT,
            ~eventName=NETCETERA_SDK,
            (),
          )
          onFailure(externalThreeDsModuleStatus.errorMsg)
          reject()
        } else {
          resolve()
        }
      })
    }
    let handleNativeThreeDs = async () => {
      let isFinalRetrieve = try {
        await checkSDKPresence()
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
    handleNativeThreeDs()->ignore
  }
}
