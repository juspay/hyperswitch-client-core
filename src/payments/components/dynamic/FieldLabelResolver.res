let resolvePlaceholder = (
  field: SuperpositionTypes.fieldConfig,
  getLocalized: string => option<string>,
) =>
  switch field.customPlaceholderText {
  | Some(text) if text !== "" => text
  | _ =>
    switch field.placeholderLocalizationKey {
    | Some(key) => getLocalized(key)->Option.getOr(field.defaultLabelText)
    | None => field.defaultLabelText
    }
  }
