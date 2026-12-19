import { validatePhoneMetadata } from "./phone_metadata.ts";

Deno.test("validates a known E.164 number using local numbering metadata", () => {
  const result = validatePhoneMetadata("+442083661177", true);
  if (result.status !== "valid") throw new Error("Expected valid status.");
  if (result.region !== "GB") throw new Error("Expected GB region.");
  if (result.number_type !== "fixed_line") throw new Error("Expected fixed_line type.");
  if (result.number_masked !== "+44********77") throw new Error("Unexpected masking.");
});

Deno.test("rejects unknown calling codes without returning the raw input", () => {
  const result = validatePhoneMetadata("+999123456789", true);
  if (result.status !== "invalid") throw new Error("Expected invalid status.");
  if (JSON.stringify(result).includes("+999123456789")) throw new Error("Raw number leaked.");
});

Deno.test("requires explicit user initiation", () => {
  const result = validatePhoneMetadata("+442083661177", false);
  if (result.status !== "blocked" || result.reason !== "USER_INITIATED_CHECK_REQUIRED") {
    throw new Error("Non-user-initiated validation was not blocked.");
  }
});

Deno.test("rejects non-E.164 input and masks invalid values", () => {
  const result = validatePhoneMetadata("02083661177", true);
  if (result.status !== "invalid" || result.reason !== "E164_REQUIRED") {
    throw new Error("Non-E.164 input was not rejected.");
  }
  if (JSON.stringify(result).includes("02083661177")) throw new Error("Raw number leaked.");
});

Deno.test("Control Room dispatches phone validation only after session authentication", async () => {
  const source = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
  const sessionGate = source.indexOf('if(!sess)return new Response(JSON.stringify({error:"session_expired"})');
  const actionRoute = source.indexOf('else if(action==="phone_metadata_validate")');
  if (sessionGate < 0 || actionRoute < 0 || actionRoute < sessionGate) {
    throw new Error("Phone metadata action is not behind the Control Room session gate.");
  }
  if (source.includes('requestAction==="phone_metadata_validate"')) {
    throw new Error("Phone metadata action must not use the internal-key bypass.");
  }
});
