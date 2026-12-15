@module("../../app.json") external appName: string = "name"
@module("../../app.json") external headlessAppName: string = "headless"

let sheetRoot = ref(None)

let getSheetRoot = () =>
  switch sheetRoot.contents {
  | Some(component) => component
  | None =>
    let component = Sentry.withSentry(App.make)
    sheetRoot := Some(component)
    component
  }

ReactNative.AppRegistry.registerComponent(appName, getSheetRoot)
ReactNative.AppRegistry.registerComponent(headlessAppName, () => HeadlessTask.make)
