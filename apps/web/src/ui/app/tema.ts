/**
 * Tema Danfy para os componentes UI5: os parâmetros de tema do UI5 (nomes `--sap*`) passam a apontar para
 * os tokens Danfy (`--dfy-*`). Como os tokens já mudam com `[data-theme]`, a folha vale para claro e escuro.
 * O tema base do UI5 (Horizon claro/escuro) só entra pelos identificadores técnicos abaixo.
 */

export type TemaBaseUi5 = "sap_horizon" | "sap_horizon_dark";

/** Tema base conforme o atributo `data-theme` do `<html>` (já resolvido para light ou dark). */
export function temaUi5(dataTheme: string | null | undefined): TemaBaseUi5 {
  return dataTheme === "dark" ? "sap_horizon_dark" : "sap_horizon";
}

/** Classe do contêiner da área logada; a folha só vale dentro dela. */
export const CLASSE_APP = "dfy-app";

const FONTE = "var(--dfy-font)";

export const PARAMETROS_UI5: Record<string, string> = {
  // Marca e destaque
  "--sapBrandColor": "var(--dfy-primary)",
  "--sapHighlightColor": "var(--dfy-primary)",
  "--sapSelectedColor": "var(--dfy-primary)",
  "--sapLinkColor": "var(--dfy-primary)",
  "--sapLink_Hover_Color": "var(--dfy-primary)",
  "--sapContent_FocusColor": "var(--dfy-primary)",
  "--sapContent_ContrastFocusColor": "var(--dfy-surface)",
  "--sapActiveColor": "var(--dfy-primary-soft)",
  "--sapSelectedBackground": "var(--dfy-primary-soft)",
  "--sapList_SelectionBackgroundColor": "var(--dfy-primary-soft)",
  "--sapList_Hover_Background": "var(--dfy-primary-soft)",
  "--sapButton_Emphasized_Background": "var(--dfy-primary)",
  "--sapButton_Emphasized_BorderColor": "var(--dfy-primary)",
  "--sapButton_Emphasized_Hover_Background": "var(--dfy-primary)",
  "--sapButton_Emphasized_Hover_BorderColor": "var(--dfy-primary)",
  "--sapButton_Emphasized_TextColor": "var(--dfy-surface)",
  "--sapButton_Background": "var(--dfy-surface)",
  "--sapButton_BorderColor": "var(--dfy-primary)",
  "--sapButton_TextColor": "var(--dfy-primary)",
  "--sapButton_Hover_Background": "var(--dfy-primary-soft)",
  "--sapButton_Hover_BorderColor": "var(--dfy-primary)",

  // Fundos e superfícies
  "--sapBackgroundColor": "var(--dfy-bg)",
  "--sapBaseColor": "var(--dfy-surface)",
  "--sapShellColor": "var(--dfy-surface)",
  "--sapShell_Background": "var(--dfy-surface)",
  "--sapShell_BorderColor": "var(--dfy-border)",
  "--sapShell_TextColor": "var(--dfy-text)",
  "--sapShell_InteractiveTextColor": "var(--dfy-muted)",
  "--sapShell_Hover_Background": "var(--dfy-primary-soft)",
  "--sapShell_Active_Background": "var(--dfy-primary-soft)",
  "--sapShell_Active_TextColor": "var(--dfy-primary)",
  "--sapShell_Navigation_Background": "var(--dfy-surface)",
  "--sapGroup_ContentBackground": "var(--dfy-surface)",
  "--sapGroup_ContentBorderColor": "var(--dfy-border)",
  "--sapGroup_TitleBackground": "var(--dfy-surface)",
  "--sapTile_Background": "var(--dfy-surface)",
  "--sapTile_BorderColor": "var(--dfy-border)",
  "--sapList_Background": "var(--dfy-surface)",
  "--sapList_BorderColor": "var(--dfy-border)",
  "--sapList_HeaderBackground": "var(--dfy-surface)",
  "--sapPageHeader_Background": "var(--dfy-surface)",
  "--sapPageHeader_BorderColor": "var(--dfy-border)",
  "--sapToolbar_Background": "var(--dfy-surface)",
  "--sapField_Background": "var(--dfy-surface)",
  "--sapField_BorderColor": "var(--dfy-border)",
  "--sapField_TextColor": "var(--dfy-text)",
  "--sapField_Hover_Background": "var(--dfy-surface)",
  "--sapPopover_Background": "var(--dfy-surface)",
  "--sapContent_ForegroundBorderColor": "var(--dfy-border)",
  "--sapContent_ForegroundColor": "var(--dfy-border)",
  "--sapContent_Shadow0": "var(--dfy-shadow-1)",
  "--sapContent_Shadow1": "var(--dfy-shadow-1)",
  "--sapContent_Shadow2": "var(--dfy-shadow-2)",
  "--sapContent_Shadow3": "var(--dfy-shadow-2)",

  // Texto
  "--sapTextColor": "var(--dfy-text)",
  "--sapHeaderTextColor": "var(--dfy-text)",
  "--sapTitleColor": "var(--dfy-text)",
  "--sapContent_LabelColor": "var(--dfy-muted)",
  "--sapContent_IconColor": "var(--dfy-muted)",
  "--sapContent_NonInteractiveIconColor": "var(--dfy-muted)",
  "--sapContent_MarkerTextColor": "var(--dfy-muted)",
  "--sapField_PlaceholderTextColor": "var(--dfy-muted)",

  // Estados
  "--sapPositiveColor": "var(--dfy-success)",
  "--sapPositiveBackground": "var(--dfy-success-soft)",
  "--sapPositiveBorderColor": "var(--dfy-success)",
  "--sapNegativeColor": "var(--dfy-error)",
  "--sapNegativeBackground": "var(--dfy-error-soft)",
  "--sapNegativeBorderColor": "var(--dfy-error)",
  "--sapErrorColor": "var(--dfy-error)",
  "--sapErrorBackground": "var(--dfy-error-soft)",
  "--sapErrorBorderColor": "var(--dfy-error)",
  "--sapSuccessColor": "var(--dfy-success)",
  "--sapSuccessBackground": "var(--dfy-success-soft)",
  "--sapSuccessBorderColor": "var(--dfy-success)",

  // Raios
  "--sapElement_BorderCornerRadius": "var(--dfy-radius-s)",
  "--sapButton_BorderCornerRadius": "var(--dfy-radius-s)",
  "--sapField_BorderCornerRadius": "var(--dfy-radius-s)",
  "--sapTile_BorderCornerRadius": "var(--dfy-radius-m)",
  "--sapPopover_BorderCornerRadius": "var(--dfy-radius-m)",
  "--sapGroup_BorderCornerRadius": "var(--dfy-radius-m)",
  "--sapContent_BorderCornerRadius": "var(--dfy-radius-m)",

  // Fonte do sistema no lugar da fonte do tema
  "--sapFontFamily": FONTE,
  "--sapFontHeaderFamily": FONTE,
  "--sapFontSemiboldFamily": FONTE,
  "--sapFontSemiboldDuplexFamily": FONTE,
  "--sapFontBoldFamily": FONTE,
  "--sapFontLightFamily": FONTE,
  "--sapFontCondensedFamily": FONTE,
  "--sapFontCode": "ui-monospace, Consolas, monospace",
  "--sapFontCodeFamily": "ui-monospace, Consolas, monospace",
};

/** Folha de estilo escopada ao contêiner da área logada. */
export function folhaTemaUi5(): string {
  const corpo = Object.entries(PARAMETROS_UI5)
    .map(([nome, valor]) => `${nome}:${valor}`)
    .join(";");
  return `.${CLASSE_APP}{${corpo};font-family:${FONTE}}`;
}
