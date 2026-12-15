let useFetchPaymentMethodSessionList = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let config = ApiConfigHook.useApiConfig()
  () => {
    switch nativeProp.paymentSessionConfig.pmSessionId {
    | Some(pmSessionId) => ApiPaymentMethodSessions.list(config, ~pmSessionId)
    | None => Promise.resolve((ApiClient.NoResponse: ApiClient.response<_>))
    }
  }
}

let useDeletePaymentMethodSession = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let config = ApiConfigHook.useApiConfig()
  (~paymentMethodToken: string) => {
    switch nativeProp.paymentSessionConfig.pmSessionId {
    | Some(pmSessionId) =>
      ApiPaymentMethodSessions.delete(config, ~pmSessionId, ~paymentMethodToken)
    | None => Promise.resolve((ApiClient.NoResponse: ApiClient.response<_>))
    }
  }
}

let useUpdateSavedPaymentMethod = () => {
  let (nativeProp, _) = React.useContext(NativePropContext.nativePropContext)
  let config = ApiConfigHook.useApiConfig()
  (~paymentMethodToken: string, ~cardDetails: JSON.t) => {
    switch nativeProp.paymentSessionConfig.pmSessionId {
    | Some(pmSessionId) =>
      ApiPaymentMethodSessions.update(config, ~pmSessionId, ~paymentMethodToken, ~cardDetails)
    | None => Promise.resolve((ApiClient.NoResponse: ApiClient.response<_>))
    }
  }
}
