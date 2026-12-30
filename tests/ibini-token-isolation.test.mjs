import test from 'node:test';
import assert from 'node:assert/strict';
import { selectTelegramBotToken } from '../supabase/functions/telegram_bot/telegram-bot-token.mjs';

test('BIN bot accepts only its dedicated secret and never falls back to another bot token', () => {
  const result = selectTelegramBotToken({
    businessName: 'MIDAD BIN Tools',
    databaseToken: 'database-token-must-be-ignored',
    env: {
      MIDAD_IBINI_BOT_TOKEN: '',
      AIMIDAD_BOT_TOKEN: 'aimidad-token',
      TELEGRAM_BOT_TOKEN: 'legacy-token',
      MIDADROOM_BOT_TOKEN: 'room-token'
    }
  });
  assert.equal(result.kind, 'bin');
  assert.equal(result.token, '');
  assert.equal(result.tokenSource, null);
});

test('BIN bot selects its dedicated secret when configured', () => {
  const result = selectTelegramBotToken({
    businessName: 'MIDAD BIN Tools',
    env: { MIDAD_IBINI_BOT_TOKEN: 'ibini-test-token', AIMIDAD_BOT_TOKEN: 'aimidad-token' }
  });
  assert.equal(result.kind, 'bin');
  assert.equal(result.token, 'ibini-test-token');
  assert.equal(result.tokenSource, 'MIDAD_IBINI_BOT_TOKEN');
});

test('MIDAD AI Room retains its existing dedicated-token behavior', () => {
  const result = selectTelegramBotToken({
    businessName: 'MIDAD AI Room',
    env: { MIDADROOM_BOT_TOKEN: 'room-token', AIMIDAD_BOT_TOKEN: 'aimidad-token' }
  });
  assert.equal(result.kind, 'room');
  assert.equal(result.token, 'room-token');
  assert.equal(result.tokenSource, 'MIDADROOM_BOT_TOKEN');
});

test('standard MIDAD bots retain existing database and environment fallback order', () => {
  assert.equal(selectTelegramBotToken({
    businessName: 'MIDAD AI',
    databaseToken: 'db-token',
    env: { AIMIDAD_BOT_TOKEN: 'aimidad-token' }
  }).token, 'db-token');
  assert.equal(selectTelegramBotToken({
    businessName: 'MIDAD AI',
    env: { AIMIDAD_BOT_TOKEN: 'aimidad-token', TELEGRAM_BOT_TOKEN: 'legacy-token' }
  }).token, 'aimidad-token');
  assert.equal(selectTelegramBotToken({
    businessName: 'MIDAD AI',
    env: { TELEGRAM_BOT_TOKEN: 'legacy-token' }
  }).token, 'legacy-token');
});
