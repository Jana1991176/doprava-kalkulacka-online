import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const port = process.env.PORT || 3000;

const austromarUser = process.env.AUSTROMAR_USER || "";
const austromarPass = process.env.AUSTROMAR_PASS || "";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function extractCookie(setCookieHeader) {
  if (!setCookieHeader) {
    return "";
  }
  if (Array.isArray(setCookieHeader)) {
    return setCookieHeader.map((entry) => entry.split(";")[0]).join("; ");
  }
  return setCookieHeader.split(",").map((entry) => entry.split(";")[0]).join("; ");
}

function extractMatch(html, regex) {
  const match = html.match(regex);
  return match?.[1]?.trim() || "";
}

app.post("/api/austromar-quote", async (req, res) => {
  try {
    if (!austromarUser || !austromarPass) {
      return res.status(400).json({
        error: "Chýbajú AUSTROMAR_USER / AUSTROMAR_PASS environment premenné."
      });
    }

    const zip = String(req.body.zip || "").trim();
    const weight = Number(req.body.weight || 0);
    const measure = Number(req.body.measure || 0);
    const country = String(req.body.country || "SK").trim() || "SK";
    const cfsId = String(req.body.cfsId || "4").trim() || "4";

    if (!zip || weight <= 0 || measure <= 0) {
      return res.status(400).json({ error: "Neplatné vstupy (ZIP, hmotnosť, objem)." });
    }

    const loginUrl = "https://system.austromar.com/WWW/CustomerCorner/TruckingTarif.php?Par1=&OnlineBooking=";
    const loginBody = new URLSearchParams({
      AuthorizationId: austromarUser,
      AuthorizationPwdText: austromarPass,
      Login: "Login"
    });

    const loginResp = await fetch(loginUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: loginBody.toString(),
      redirect: "follow"
    });

    const loginHtml = await loginResp.text();
    const cookie = extractCookie(loginResp.headers.get("set-cookie"));

    const authHash = extractMatch(loginHtml, /name="AuthorizationPwd" value="([^"]+)"/i);
    const authIdHidden = extractMatch(loginHtml, /name="AuthorizationId" value="([^"]+)"/i) || austromarUser;

    if (!authHash) {
      return res.status(502).json({ error: "Prihlásenie do Austromar sa nepodarilo." });
    }

    const searchBody = new URLSearchParams({
      ZIP: zip,
      Weight: String(weight),
      Measure: String(measure),
      AuthorizationId: authIdHidden,
      AuthorizationPwd: authHash,
      Country: country,
      CFSId: cfsId,
      Search: "Search"
    });

    const searchResp = await fetch("https://system.austromar.com/WWW/CustomerCorner/TruckingTarif.php", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        ...(cookie ? { Cookie: cookie } : {})
      },
      body: searchBody.toString(),
      redirect: "follow"
    });

    const resultHtml = await searchResp.text();

    const quoteId = extractMatch(resultHtml, /Trucking Quote Id[\s\S]*?<FONT[^>]*>([^<]+)<\/FONT>/i);
    const totalText = extractMatch(resultHtml, /<B>Total<\/B>[\s\S]*?<FONT[^>]*>([^<]+)<\/FONT>/i)
      || extractMatch(resultHtml, /Total<\/TH><TH[^>]*><FONT[^>]*>([^<]+)<\/FONT>/i);

    const totalValue = extractMatch(totalText, /(\d+(?:[\.,]\d+)?)/);
    const currency = extractMatch(totalText, /(EUR|CZK|HUF|PLN)/i) || "EUR";

    if (!totalValue) {
      return res.status(502).json({
        error: "Výsledná cena sa nepodarila získať z Austromar odpovede.",
        debugHint: "Skontroluj vstupy (ZIP/Weight/Measure/Country/CFS)."
      });
    }

    const totalEur = Number(totalValue.replace(",", "."));

    return res.json({
      source: "Austromar",
      quoteId,
      totalText,
      total: totalEur,
      currency,
      inputs: { zip, weight, measure, country, cfsId }
    });
  } catch (error) {
    return res.status(500).json({
      error: "Chyba pri komunikácii s Austromar.",
      detail: String(error?.message || error)
    });
  }
});

app.listen(port, () => {
  console.log(`Server beží na http://localhost:${port}`);
});