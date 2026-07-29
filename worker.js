// Cloudflare Worker (unified Workers-with-assets platform)
// Serves the static site (index.html, assets/) and handles the lead form
// at POST /send-lead server-side. Holds the Resend API key via the
// RESEND_API_KEY secret set in the dashboard (Settings > Variables and
// secrets). The key never ships to the browser.

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function handleSendLead(request, env) {
  if (request.method !== "POST") {
    return json({ success: false, error: "Method not allowed" }, 405);
  }

  let formData;
  try {
    formData = await request.formData();
  } catch (err) {
    return json({ success: false, error: "Invalid form submission" }, 400);
  }

  const name = (formData.get("name") || "").toString().trim();
  const email = (formData.get("email") || "").toString().trim();
  const phone = (formData.get("phone") || "").toString().trim();
  const address = (formData.get("address") || "").toString().trim();
  const timeline = (formData.get("considering") || "").toString().trim();
  const message = (formData.get("message") || "").toString().trim();

  if (!name) {
    return json({ success: false, error: "Name is required" }, 400);
  }

  const TO_EMAIL = "aloha@waikoloaproperties.com";
  // Must be on a domain verified inside Resend (Resend > Domains).
  const FROM_EMAIL = "leads@waikoloaproperties.com";

  let html = "<h2>New Seller Lead &mdash; Waikoloa Landing Page</h2>";
  html += `<p><strong>Name:</strong> ${esc(name)}</p>`;
  if (email) html += `<p><strong>Email:</strong> ${esc(email)}</p>`;
  if (phone) html += `<p><strong>Phone:</strong> ${esc(phone)}</p>`;
  if (address) html += `<p><strong>Property Address:</strong> ${esc(address)}</p>`;
  if (timeline) html += `<p><strong>Timeline:</strong> ${esc(timeline)}</p>`;
  if (message) html += `<p><strong>Message:</strong><br>${esc(message).replace(/\n/g, "<br>")}</p>`;

  const payload = {
    from: `Waikoloa Properties Site <${FROM_EMAIL}>`,
    to: [TO_EMAIL],
    subject: `New Seller Lead: ${name}`,
    html,
  };
  if (email) payload.reply_to = email;

  if (!env.RESEND_API_KEY) {
    return json({ success: false, error: "Server is not configured (missing API key)" }, 500);
  }

  let resendRes;
  try {
    resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    return json({ success: false, error: "Could not reach email service" }, 502);
  }

  if (resendRes.ok) {
    return json({ success: true });
  }

  const detail = await resendRes.text();
  return json({ success: false, error: "Email service error", detail }, 502);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/send-lead") {
      return handleSendLead(request, env);
    }

    // Everything else: serve the static site (index.html, assets/, etc.)
    return env.ASSETS.fetch(request);
  },
};
