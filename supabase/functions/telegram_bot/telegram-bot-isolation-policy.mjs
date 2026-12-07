const BIN_BUSINESS_NAME = "MIDAD BIN Tools";

export function isBinBot(bot) {
  return String(bot?.business_name || "").trim() === BIN_BUSINESS_NAME;
}

export function isPollerEligible(bot) {
  if (!bot || isBinBot(bot)) return false;
  return bot.active === true && String(bot.platform || "").toLowerCase() === "telegram";
}

export function verifyBotWebhookSecret({ bot, providedSecret, env = {} } = {}) {
  const received = String(providedSecret || "");
  if (isBinBot(bot)) {
    const expected = String(env.MIDAD_IBINI_WEBHOOK_SECRET || "");
    return expected.length > 0 && received.length > 0 && received === expected;
  }

  const expected = String(env.TELEGRAM_WEBHOOK_SECRET || "");
  // Preserve the deployed legacy behavior for existing non-BIN bots:
  // if no shared secret is configured, the router does not reject on this check.
  if (!expected) return true;
  return received.length > 0 && received === expected;
}
