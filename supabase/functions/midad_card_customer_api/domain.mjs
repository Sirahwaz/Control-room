const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.length > 0;
const isMinorUnits = (value) => typeof value === "string" && /^-?\d+$/.test(value);

export function normalizeActivityLimit(value) {
  const parsed = value === null || value === undefined || value === "" ? 20 : Number(value);
  if (!Number.isInteger(parsed)) return 20;
  return Math.min(50, Math.max(1, parsed));
}

export function sanitizeCustomerSnapshot(value) {
  if (!isRecord(value) || !Array.isArray(value.accounts) || !Array.isArray(value.activity)) {
    throw new Error("invalid_customer_snapshot");
  }

  const accounts = value.accounts.map((account) => {
    if (!isRecord(account) || !isText(account.id) ||
        account.funding_model !== "PREPAID" ||
        !/^[A-Z]{3}$/.test(account.currency || "") ||
        !isText(account.status) ||
        !isMinorUnits(account.available_balance_minor) ||
        !isMinorUnits(account.held_balance_minor) ||
        !Array.isArray(account.cards)) {
      throw new Error("invalid_customer_snapshot");
    }

    const cards = account.cards.map((card) => {
      if (!isRecord(card) || !isText(card.id) || !isText(card.status) ||
          !(card.expiry_month === null || (Number.isInteger(card.expiry_month) && card.expiry_month >= 1 && card.expiry_month <= 12)) ||
          !(card.expiry_year === null || (Number.isInteger(card.expiry_year) && card.expiry_year >= 2020 && card.expiry_year <= 2200))) {
        throw new Error("invalid_customer_snapshot");
      }
      return {
        id: card.id,
        status: card.status,
        expiry_month: card.expiry_month,
        expiry_year: card.expiry_year,
        created_at: typeof card.created_at === "string" ? card.created_at : null,
      };
    });

    return {
      id: account.id,
      funding_model: account.funding_model,
      currency: account.currency,
      status: account.status,
      created_at: typeof account.created_at === "string" ? account.created_at : null,
      available_balance_minor: account.available_balance_minor,
      held_balance_minor: account.held_balance_minor,
      cards,
    };
  });

  const activity = value.activity.map((item) => {
    if (!isRecord(item) || !isText(item.id) || !isText(item.card_id) ||
        !isMinorUnits(item.amount_minor) || !/^[A-Z]{3}$/.test(item.currency || "") ||
        !isText(item.decision) || !isText(item.status) || !isText(item.occurred_at)) {
      throw new Error("invalid_customer_snapshot");
    }
    return {
      id: item.id,
      card_id: item.card_id,
      amount_minor: item.amount_minor,
      currency: item.currency,
      decision: item.decision,
      status: item.status,
      merchant_ref: typeof item.merchant_ref === "string" ? item.merchant_ref.slice(0, 160) : null,
      merchant_category_code: typeof item.merchant_category_code === "string" ? item.merchant_category_code : null,
      reason_code: typeof item.reason_code === "string" ? item.reason_code : null,
      occurred_at: item.occurred_at,
    };
  });

  return { accounts, activity };
}
