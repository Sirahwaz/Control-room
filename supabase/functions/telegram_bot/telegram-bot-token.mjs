export function selectTelegramBotToken({ businessName, databaseToken = "", env = {} } = {}) {
  const name = String(businessName || "").trim();
  const dbToken = String(databaseToken || "").trim();

  if (name === "MIDAD BIN Tools") {
    const token = String(env.MIDAD_IBINI_BOT_TOKEN || "").trim();
    return { kind: "bin", token, tokenSource: token ? "MIDAD_IBINI_BOT_TOKEN" : null };
  }

  if (name === "MIDAD AI Room") {
    const token = dbToken || String(env.MIDADROOM_BOT_TOKEN || "").trim();
    return {
      kind: "room",
      token,
      tokenSource: dbToken ? "bot_configs" : token ? "MIDADROOM_BOT_TOKEN" : null
    };
  }

  const aimidad = String(env.AIMIDAD_BOT_TOKEN || "").trim();
  const legacy = String(env.TELEGRAM_BOT_TOKEN || "").trim();
  const token = dbToken || aimidad || legacy;
  return {
    kind: "standard",
    token,
    tokenSource: dbToken ? "bot_configs" : aimidad ? "AIMIDAD_BOT_TOKEN" : legacy ? "TELEGRAM_BOT_TOKEN" : null
  };
}
