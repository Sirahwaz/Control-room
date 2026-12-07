import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isBinBot,
  isPollerEligible,
  verifyBotWebhookSecret
} from '../supabase/functions/telegram_bot/telegram-bot-isolation-policy.mjs';

test('BIN identity is matched by exact business name', () => {
  assert.equal(isBinBot({ business_name: 'MIDAD BIN Tools' }), true);
  assert.equal(isBinBot({ business_name: 'MIDAD AI' }), false);
  assert.equal(isBinBot({ business_name: 'MIDAD BIN Tools Clone' }), false);
});

test('poller excludes BIN regardless of active Telegram status', () => {
  assert.equal(isPollerEligible({ business_name: 'MIDAD BIN Tools', active: true, platform: 'telegram' }), false);
  assert.equal(isPollerEligible({ business_name: 'MIDAD BIN Tools', active: false, platform: 'telegram' }), false);
});

test('poller preserves eligibility for active non-BIN Telegram bots', () => {
  assert.equal(isPollerEligible({ business_name: 'MIDAD AI', active: true, platform: 'telegram' }), true);
  assert.equal(isPollerEligible({ business_name: 'MIDAD AI Room', active: true, platform: 'telegram' }), true);
});

test('poller rejects inactive or non-Telegram bots', () => {
  assert.equal(isPollerEligible({ business_name: 'MIDAD AI', active: false, platform: 'telegram' }), false);
  assert.equal(isPollerEligible({ business_name: 'MIDAD AI', active: true, platform: 'discord' }), false);
});

test('BIN webhook validation fails closed when dedicated secret is missing', () => {
  assert.equal(verifyBotWebhookSecret({
    bot: { business_name: 'MIDAD BIN Tools' },
    providedSecret: '',
    env: { TELEGRAM_WEBHOOK_SECRET: 'shared-secret' }
  }), false);
});

test('BIN webhook validation accepts only its dedicated secret', () => {
  const bot = { business_name: 'MIDAD BIN Tools' };
  const env = {
    MIDAD_IBINI_WEBHOOK_SECRET: 'ibini-webhook-secret',
    TELEGRAM_WEBHOOK_SECRET: 'shared-secret'
  };
  assert.equal(verifyBotWebhookSecret({ bot, providedSecret: 'ibini-webhook-secret', env }), true);
  assert.equal(verifyBotWebhookSecret({ bot, providedSecret: 'shared-secret', env }), false);
});

test('standard bot webhook validation preserves the shared-secret contract', () => {
  const bot = { business_name: 'MIDAD AI' };
  const env = { TELEGRAM_WEBHOOK_SECRET: 'shared-secret' };
  assert.equal(verifyBotWebhookSecret({ bot, providedSecret: 'shared-secret', env }), true);
  assert.equal(verifyBotWebhookSecret({ bot, providedSecret: 'wrong', env }), false);
});

test('MIDAD AI Room remains on its current shared webhook-secret contract', () => {
  assert.equal(verifyBotWebhookSecret({
    bot: { business_name: 'MIDAD AI Room' },
    providedSecret: 'shared-secret',
    env: { TELEGRAM_WEBHOOK_SECRET: 'shared-secret', MIDAD_IBINI_WEBHOOK_SECRET: 'ibini-secret' }
  }), true);
});
