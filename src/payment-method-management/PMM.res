@module("../../app.json") external pmmAppName: string = "pmm"

let pmmRoot = ref(None)

let getPMMRoot = () =>
  switch pmmRoot.contents {
  | Some(component) => component
  | None =>
    let component = Sentry.withSentry(PMMRoot.make)
    pmmRoot := Some(component)
    component
  }

ReactNative.AppRegistry.registerComponent(pmmAppName, getPMMRoot)
