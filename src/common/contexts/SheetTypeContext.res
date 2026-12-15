type sheetType = ButtonSheet | DynamicFieldsSheet

type sheetTypeData = {
  sheetType: sheetType,
  setSheetType: sheetType => unit,
}

let sheetTypeContext = React.createContext({
  sheetType: ButtonSheet,
  setSheetType: _ => (),
})

module Provider = {
  let make = React.Context.provider(sheetTypeContext)
}
