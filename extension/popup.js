// Reads the job on the current tab only when you click the button, and only the standard job info pages publish
// for search engines (schema.org JobPosting). On LinkedIn and Indeed we read nothing from the page: just its title and link.
const SITE = "https://gradrise.app";
const $ = (id) => document.getElementById(id);

function readJob() {
  const out = { title: "", company: "", closes: "" };
  const visit = (n) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach(visit);
    if (n["@graph"]) visit(n["@graph"]);
    const t = [].concat(n["@type"] || []);
    if (t.includes("JobPosting") && !out.title) {
      out.title = n.title || "";
      const org = n.hiringOrganization;
      out.company = (typeof org === "string" ? org : org && org.name) || "";
      out.closes = (n.validThrough || "").slice(0, 10);
    }
  };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(s.textContent)); } catch (e) {}
  }
  if (!out.company) out.company = (document.querySelector('meta[property="og:site_name"]') || {}).content || "";
  if (!out.title) out.title = (document.querySelector('meta[property="og:title"]') || {}).content || document.title;
  return out;
}

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let job = { title: tab.title || "", company: "", closes: "" };
  const host = new URL(tab.url).hostname;
  if (!/(^|\.)(linkedin\.com|indeed\.com)$/.test(host) && /^https?:/.test(tab.url)) {
    try {
      const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readJob });
      if (r && r.result) job = { ...job, ...Object.fromEntries(Object.entries(r.result).filter(([, v]) => v)) };
    } catch (e) { /* some pages block extensions; the fields stay editable */ }
  }
  if (!job.company) job.company = host.replace(/^(www|jobs|careers|boards|apply)\./, "").split(".")[0].replace(/^./, (c) => c.toUpperCase());
  $("title").value = job.title.replace(/\s*[|\-–]\s*(LinkedIn|Indeed|Careers?|Jobs?)\b.*$/i, "").slice(0, 140);
  $("company").value = job.company.slice(0, 80);
  $("closes").value = /^\d{4}-\d{2}-\d{2}$/.test(job.closes) ? job.closes : "";
  $("save").onclick = () => {
    const q = new URLSearchParams({ title: $("title").value, company: $("company").value, url: tab.url, closes: $("closes").value });
    chrome.tabs.create({ url: `${SITE}/save?${q}` });
    window.close();
  };
})();
