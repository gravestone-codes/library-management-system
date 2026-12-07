// Mobile Money (MTN MoMo Collection API): ask a member's phone to pay, then
// read whether they approved. Every setting comes from the environment.
const { randomUUID } = require("crypto");

const env = (name) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
};

let token = null; // { value, expires }

async function accessToken() {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const basic = Buffer.from(`${env("MOMO_COLLECTION_API_USER")}:${env("MOMO_COLLECTION_API_KEY")}`).toString("base64");
  const res = await fetch(`${env("MOMO_BASE_URL")}/collection/token/`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Ocp-Apim-Subscription-Key": env("MOMO_COLLECTION_SUBSCRIPTION_KEY"),
    },
  });
  if (!res.ok) throw new Error(`MoMo token: ${res.status}`);
  const body = await res.json();
  token = { value: body.access_token, expires: Date.now() + body.expires_in * 1000 };
  return token.value;
}

async function headers() {
  return {
    Authorization: `Bearer ${await accessToken()}`,
    "Ocp-Apim-Subscription-Key": env("MOMO_COLLECTION_SUBSCRIPTION_KEY"),
    "X-Target-Environment": env("MOMO_TARGET_ENVIRONMENT"),
  };
}

// 0788 123 456 -> 250788123456, the form MoMo wants.
const msisdn = (phone) => {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? `250${digits.slice(1)}` : digits;
};

// Asks the phone to pay. Returns the reference to check the payment with.
// The money is not paid yet: the member still has to approve on their phone.
async function requestToPay({ amount, phone, message }) {
  const reference = randomUUID();
  const res = await fetch(`${env("MOMO_BASE_URL")}/collection/v1_0/requesttopay`, {
    method: "POST",
    headers: { ...(await headers()), "X-Reference-Id": reference, "Content-Type": "application/json" },
    body: JSON.stringify({
      amount: String(amount),
      currency: process.env.MOMO_CURRENCY || "RWF",
      externalId: reference,
      payer: { partyIdType: "MSISDN", partyId: msisdn(phone) },
      payerMessage: message,
      payeeNote: message,
    }),
  });
  if (res.status !== 202) throw new Error(`MoMo request to pay: ${res.status} ${await res.text()}`);
  return reference;
}

// PENDING, SUCCESSFUL or FAILED (with a reason).
async function status(reference) {
  const res = await fetch(`${env("MOMO_BASE_URL")}/collection/v1_0/requesttopay/${reference}`, {
    headers: await headers(),
  });
  if (!res.ok) throw new Error(`MoMo status: ${res.status}`);
  return res.json();
}

module.exports = { requestToPay, status };
