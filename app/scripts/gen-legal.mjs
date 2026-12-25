// Builds the public privacy-policy, terms-of-service and data-deletion pages from the same text the app shows
// (src/privacyText.ts), so the web pages and the in-app Privacy Policy never disagree.
// Run: node scripts/gen-legal.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { POLICY, POLICY_EMAIL, POLICY_TITLE } from '../src/privacyText.ts';

const NAME = 'Shivam365';
const SITE = 'https://shivam365.xyz';
const UPDATED = 'December 25, 2026';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `*{box-sizing:border-box}
body{margin:0;padding:0 0 24px;background:#f7f9fa;color:#263244;font-family:Roboto,'Segoe UI',Arial,sans-serif;line-height:1.7}
.bar{background:#1d9bd8;color:#fff;font-size:22px;font-weight:600;padding:16px 22px;box-shadow:0 2px 6px rgba(0,0,0,.18)}
.card{max-width:850px;margin:18px auto 0;background:#fff;padding:28px 30px;border:1px solid #e3edf5;border-radius:14px;box-shadow:0 3px 18px rgba(0,0,0,.05)}
h1{font-size:22px;color:#172033;margin:4px 0 12px}
h2{font-size:21px;color:#172033;margin:28px 0 10px}
h3{font-size:17px;color:#172033;margin:20px 0 8px}
p{margin:10px 0}li{margin:7px 0}
a{color:#1596bd;overflow-wrap:anywhere}
.updated{color:#667085;font-size:14px}
label{display:block;font-weight:600;margin:16px 0 7px}
input,textarea{width:100%;padding:13px;border:1px solid #d8dce2;border-radius:9px;font:inherit;font-size:15px}
textarea{height:88px;resize:vertical}
button{width:100%;border:0;border-radius:9px;background:#159fd0;color:#fff;font-size:16px;font-weight:bold;padding:14px;margin-top:22px;cursor:pointer}
.note{font-size:13px;color:#687385}
nav{margin-top:26px;font-size:14px}nav a{margin-right:14px}
button.back{width:auto;background:none;border:0;padding:0 18px 0 0;margin:0;display:flex;align-items:center;cursor:pointer}
.bar{display:flex;align-items:center}
.card.plain{max-width:1590px;margin:20px 30px 0;box-shadow:0 1px 4px rgba(0,0,0,.06);border:0;border-radius:8px;padding:10px 10px 30px;font-size:18px;line-height:30px;color:#1c2430}
.plain p{margin:0 0 30px;font-size:18px;font-weight:400}
.plain p.first{font-weight:700}
@media(max-width:600px){.card.plain{margin:12px 10px 0}.card{padding:20px 16px}h1{font-size:23px}.plain{padding:8px 8px 24px}.plain p,.plain{font-size:16px;line-height:26px}}`;

const page = (title, body, script = '', plain = false) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="description" content="${esc(title)} - ${NAME}">
<title>${esc(title)} - ${NAME}</title>
<style>${CSS}</style>
</head>
<body>
<header class="bar"><button type="button" class="back" aria-label="Back" onclick="history.back()"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>${esc(title)}</header>
<main class="card${plain ? ' plain' : ''}">
${body}
</main>${script}
</body>
</html>
`;
const write = (dir, html) => { mkdirSync(`public/${dir}`, { recursive: true }); writeFileSync(`public/${dir}/index.html`, html); };

// ---- Privacy policy: the in-app text, verbatim, as plain paragraphs (no date line) ----
let html = `<p class="first">Privacy Policy</p>\n`;
html += `<p>${esc(POLICY_TITLE)}</p>\n`;
for (const [, text] of POLICY) html += `<p>${esc(text)}</p>\n`;
write('privacy-policy', page('Privacy Policy', html, '', true));

// ---- Terms of service: consistent with the policy above ----
const terms = `<h1>Terms of Service</h1>
<p class="updated">Last updated: ${UPDATED}</p>
<p>These Terms of Service ("Terms") govern your use of the ${NAME} mobile application and the website at ${SITE} (together, the "Service"). By creating an account or using the Service you agree to these Terms and to our Privacy Policy. If you do not agree, please do not use the Service.</p>

<h2>1. The Service</h2>
<p>${NAME} lets registered users view market names, timings and declared results, and manage their own profile. Information in the Service is provided for general information only.</p>

<h2>2. Eligibility</h2>
<p>You must be at least 18 years old, and legally permitted to use the Service where you live, to create an account. Our Service does not address anyone under the age of 13, as described in the Privacy Policy.</p>

<h2>3. Your account</h2>
<ul>
<li>You register with your name, mobile number and a password. Provide accurate information and keep it up to date.</li>
<li>Keep your password confidential. You are responsible for activity under your account. Tell us promptly if you suspect unauthorised use.</li>
<li>One person may hold one account.</li>
</ul>

<h2>4. Acceptable use</h2>
<p>You agree not to: break any law; attempt to access accounts, systems or data that are not yours; interfere with or overload the Service; reverse engineer, copy or resell the Service; or use bots or automated means to access it.</p>

<h2>5. Accuracy and availability</h2>
<p>We try to keep the information in the Service accurate and up to date, but we do not guarantee that it is complete, error-free or always available. The Service may be interrupted for maintenance or other reasons.</p>

<h2>6. Intellectual property</h2>
<p>The ${NAME} name, logo, design and content belong to the Company or its licensors. You may not use them without our written permission.</p>

<h2>7. Suspension and termination</h2>
<p>We may suspend or close an account that breaches these Terms or the law. You may stop using the Service at any time and can ask us to delete your account at ${SITE}/data-deletion/.</p>

<h2>8. Disclaimer and limitation of liability</h2>
<p>The Service is provided "as is" and "as available". To the fullest extent permitted by law, the Company is not liable for any indirect or consequential loss arising from your use of, or inability to use, the Service.</p>

<h2>9. Changes</h2>
<p>We may update these Terms from time to time. The updated Terms will be posted on this page with a new "Last updated" date. Continued use of the Service after a change means you accept the new Terms.</p>

<h2>10. Governing law</h2>
<p>These Terms are governed by the laws of India. Courts in Rajasthan, India have jurisdiction over any dispute, subject to applicable law.</p>

<h2>11. Contact</h2>
<p>Questions about these Terms: <a href="mailto:${POLICY_EMAIL}">${POLICY_EMAIL}</a></p>`;
write('terms-of-service', page('Terms of Service', terms));

// ---- Data deletion: lists exactly the data the privacy policy says we collect ----
const del = `<h1>Request Account &amp; Data Deletion</h1>
<p>You can ask us to permanently delete your <strong>${NAME}</strong> account and the personal data linked to it.</p>

<form id="deletionForm">
<label for="mobile">Registered Mobile Number *</label>
<input id="mobile" type="tel" required inputmode="numeric" autocomplete="tel" pattern="[6-9][0-9]{9}" minlength="10" maxlength="10" placeholder="Your registered 10-digit mobile number">
<label for="name">Full Name *</label>
<input id="name" type="text" required autocomplete="name" placeholder="Your registered name">
<label for="email">Contact Email Address (optional)</label>
<input id="email" type="email" autocomplete="email" placeholder="Your email address">
<label for="reason">Reason for Deletion (optional)</label>
<textarea id="reason" placeholder="Optional feedback"></textarea>
<button type="submit">Submit Data Deletion Request</button>
</form>
<p class="note">Submitting opens an email with your request ready to send to ${POLICY_EMAIL}. Please send that email to complete your request.</p>

<h2>What will be deleted</h2>
<ul>
<li>Your profile: first and last name and phone number</li>
<li>Your login credentials and account</li>
<li>Usage Data linked to your account (such as device identifiers and diagnostic data)</li>
</ul>

<h2>Processing time and retention</h2>
<p>We verify the request against the registered mobile number and process it within 7 business days. We may keep certain information where the law requires it or for a lawful purpose such as security or resolving disputes, as set out in the Privacy Policy.</p>

<h2>Contact</h2>
<p>Email: <a href="mailto:${POLICY_EMAIL}">${POLICY_EMAIL}</a></p>`;
const script = `
<script>
document.getElementById("deletionForm").addEventListener("submit",function(e){
e.preventDefault();
var g=function(i){return document.getElementById(i).value.trim()};
var subject="${NAME} - Account & Data Deletion Request";
var body="Hello ${NAME} Support,\\n\\nI request permanent deletion of my ${NAME} account and associated personal data.\\n\\n"+
"Registered Mobile Number: "+g("mobile")+"\\nFull Name: "+g("name")+"\\nContact Email: "+(g("email")||"Not provided")+"\\nReason: "+(g("reason")||"Not provided")+"\\n\\nThank you.";
window.location.href="mailto:${POLICY_EMAIL}?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body);
});
</script>`;
write('data-deletion', page('Account & Data Deletion', del, script));
console.log('legal pages written');
