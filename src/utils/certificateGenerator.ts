import QRCode from 'qrcode';
import type { Certificate } from '../types';

const TEMPLATE_TITLES: Record<'donor' | 'volunteer' | 'ngo', { title: string; subtitle: string; citation: string }> = {
  donor: {
    title: 'Certificate of Gratitude',
    subtitle: 'VERIFIED SURPLUS FOOD DONOR',
    citation: 'in grateful recognition of their verified surplus food contribution',
  },
  volunteer: {
    title: 'Certificate of Rescue Excellence',
    subtitle: 'VERIFIED FOOD RESCUE VOLUNTEER',
    citation: 'in appreciation of their dedicated last-mile food rescue and safe delivery',
  },
  ngo: {
    title: 'Certificate of Community Impact',
    subtitle: 'VERIFIED NGO DISTRIBUTION PARTNER',
    citation: 'in recognition of their compassionate community food redistribution partnership',
  },
};

export async function downloadDonationCertificate(cert: Certificate): Promise<void> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://foodloop.in';
  const verifyUrl = `${origin}/verify-certificate/${encodeURIComponent(cert.certificate_number)}`;
  const logoUrl = `${origin}/images/foodloop-logo.png`;
  const template = TEMPLATE_TITLES[cert.recipient_role_template || 'donor'];

  let qrSvg = '';
  try {
    qrSvg = await QRCode.toString(verifyUrl, {
      type: 'svg',
      width: 96,
      margin: 1,
      color: { dark: '#064E3B', light: '#FFFDF7' },
    });
  } catch {
    qrSvg = '';
  }

  const co2Saved = (Number(cert.quantity_kg) * 2.5).toFixed(1);
  const issuedDate = new Date(cert.issued_at).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>FOODLOOP Certificate - ${escapeHtml(cert.certificate_number)}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Georgia', 'Segoe UI', serif;
      background: #f1f5f9;
      margin: 0;
      padding: 20px;
      color: #064e3b;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
    }
    .sheet {
      position: relative;
      width: 277mm;
      min-height: 188mm;
      background: #fffdf7;
      border: 6px solid #064e3b;
      padding: 10px;
      box-shadow: 0 24px 60px rgba(6, 78, 59, 0.16);
      overflow: hidden;
    }
    .gold-frame {
      position: relative;
      height: 100%;
      min-height: 176mm;
      border: 2.5px solid #c9a227;
      padding: 26px 38px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 310px;
      opacity: 0.06;
      pointer-events: none;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #e5d5a3;
      padding-bottom: 14px;
    }
    .brand-wrap {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .brand-wrap img {
      height: 54px;
      width: auto;
      object-fit: contain;
      background: #171717;
      padding: 8px 12px;
      border-radius: 12px;
      display: block;
    }
    .brand-text {
      font-family: 'Segoe UI', Arial, sans-serif;
    }
    .brand-name {
      font-size: 22px;
      font-weight: 800;
      color: #064e3b;
      letter-spacing: 0.5px;
    }
    .brand-tag {
      font-size: 11px;
      color: #64748b;
    }
    .badge {
      font-family: 'Segoe UI', Arial, sans-serif;
      background: #064e3b;
      color: #fef3c7;
      padding: 7px 16px;
      border-radius: 999px;
      border: 1px solid #c9a227;
      font-weight: 700;
      font-size: 11px;
      letter-spacing: 1px;
    }
    .center {
      text-align: center;
      margin: 14px 0;
      position: relative;
      z-index: 2;
    }
    .title {
      font-size: 36px;
      font-weight: 700;
      color: #064e3b;
      margin: 4px 0 6px;
    }
    .intro {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 13px;
      color: #475569;
      margin: 4px 0;
    }
    .recipient {
      font-size: 30px;
      font-weight: 700;
      color: #b45309;
      margin: 8px 0;
      border-bottom: 1.5px solid #c9a227;
      display: inline-block;
      padding: 0 24px 4px;
    }
    .citation {
      font-family: 'Segoe UI', Arial, sans-serif;
      font-size: 14px;
      color: #1e293b;
      max-width: 680px;
      margin: 8px auto 0;
      line-height: 1.5;
    }
    .stats {
      font-family: 'Segoe UI', Arial, sans-serif;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin: 16px 0 8px;
      position: relative;
      z-index: 2;
    }
    .stat {
      background: #ffffff;
      border: 1px solid #e5d5a3;
      border-radius: 12px;
      padding: 12px;
      text-align: center;
    }
    .stat-val {
      font-size: 22px;
      font-weight: 800;
      color: #064e3b;
    }
    .stat-lbl {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      margin-top: 2px;
    }
    .assump {
      font-family: 'Segoe UI', Arial, sans-serif;
      text-align: center;
      font-size: 10px;
      color: #64748b;
      margin-bottom: 8px;
    }
    .footer {
      font-family: 'Segoe UI', Arial, sans-serif;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-top: 1.5px solid #e5d5a3;
      padding-top: 14px;
      font-size: 12px;
      color: #334155;
      position: relative;
      z-index: 2;
    }
    .sig {
      text-align: center;
    }
    .sig-line {
      font-family: 'Georgia', serif;
      font-style: italic;
      font-size: 18px;
      font-weight: 700;
      color: #064e3b;
      border-bottom: 1px solid #94a3b8;
      padding: 0 18px 3px;
      margin-bottom: 4px;
    }
    .qr-box {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .qr-box svg {
      border: 1px solid #e5d5a3;
      border-radius: 6px;
    }
    @media print {
      body { background: #fff; padding: 0; }
      .sheet { box-shadow: none; width: 100%; min-height: 186mm; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <img class="watermark" src="${escapeHtml(logoUrl)}" alt="" />
    <div class="gold-frame">
      <div class="header">
        <div class="brand-wrap">
          <img src="${escapeHtml(logoUrl)}" alt="FOODLOOP Logo" />
          <div class="brand-text">
            <div class="brand-name">FOODLOOP</div>
            <div class="brand-tag">Turning Surplus Food Into Smiles • India</div>
          </div>
        </div>
        <div class="badge">${template.subtitle}</div>
      </div>

      <div class="center">
        <h1 class="title">${template.title}</h1>
        <p class="intro">THIS VERIFIED CERTIFICATE IS PROUDLY PRESENTED TO</p>
        <div class="recipient">${escapeHtml(cert.recipient_name)}</div>
        <p class="citation">
          ${template.citation} (<strong>${escapeHtml(cert.food_name)}</strong>), directly fighting hunger and reducing avoidable food waste across India.
        </p>
      </div>

      <div>
        <div class="stats">
          <div class="stat"><div class="stat-val">${cert.servings}</div><div class="stat-lbl">Verified Meals Rescued</div></div>
          <div class="stat"><div class="stat-val">${cert.quantity_kg} kg</div><div class="stat-lbl">Verified Food Saved</div></div>
          <div class="stat"><div class="stat-val">${co2Saved} kg</div><div class="stat-lbl">Est. CO₂e Prevented</div></div>
        </div>
        <div class="assump">Transparent Assumption: 2.5 kg CO₂e prevented per 1 kg of rescued surplus food (FAO/UNEP factor).</div>
      </div>

      <div class="footer">
        <div>
          <div>Certificate ID: <strong style="font-family:monospace;">${escapeHtml(cert.certificate_number)}</strong></div>
          <div style="margin-top:4px;">Issued Date: <strong>${escapeHtml(issuedDate)}</strong></div>
          <div style="margin-top:4px;font-size:10px;color:#64748b;">Verify: ${escapeHtml(verifyUrl)}</div>
        </div>
        <div class="sig">
          <div class="sig-line">Saquib Chougle</div>
          <div style="font-size:11px;font-weight:700;">Founder &amp; Super Admin, FOODLOOP</div>
        </div>
        <div class="qr-box">
          ${qrSvg}
        </div>
      </div>
    </div>
  </div>
  <script>window.onload = () => { if (window.print) setTimeout(() => window.print(), 350); };</script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cert.certificate_number}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
