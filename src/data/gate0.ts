export const GATE0_STATUS = "NOT PASSED" as const;
export const GATE0_MODELS = [
 { id:"luminous-zelio-wifi-1100", name:"Luminous Zelio WiFi 1100", rationale:"Luminous is a Schneider Electric group company.", unknowns:["Remote charge-current limiting","Forced battery mode while mains is healthy","Third-party/cloud API"], evidence:[{sourceId:"luminousParentPvMagazine",quote:"Luminous is part of Schneider Electric."},{sourceId:"luminousParentBatteriesInternational",quote:"Luminous became part of the Schneider Electric group in 2011."},{sourceId:"luminousZelioRetail",quote:"Retail listing for Zelio WiFi 1100."},{sourceId:"luminousZelioApp",quote:"Zelio Wi-Fi app store listing."}] },
 { id:"vguard-smart-pro-1200", name:"V-Guard Smart Pro 1200", rationale:"Mobile-app control; selectable charging current is advertised.", unknowns:["OEM-confirmed command interface","Forced battery mode while mains is healthy","Telemetry accuracy and sampling"], evidence:[{sourceId:"vguardSmartProRetail",quote:"Retail listing for Smart Pro 1200."},{sourceId:"vguardSmartProSolarRetail",quote:"Retail listing for Smart Pro 1200 S Solar Wi-Fi + Bluetooth."}] },
 { id:"vguard-li-smart-1300", name:"V-Guard Li-Smart 1300", rationale:"App features appear closest to the proposed household controls.", unknowns:["OEM-confirmed command interface","Forced battery mode while mains is healthy","Warranty position for short events"], evidence:[{sourceId:"vguardLiSmartProduct",quote:"Product page for Li-Smart 1300."}] }
] as const;
export const GATE0_OUTREACH_STAGES = ["Not contacted","Contacted","NDA","Docs received","Unit received","Bench tested"] as const;
export type Gate0OutreachStage = (typeof GATE0_OUTREACH_STAGES)[number];
export type Gate0ModelId = (typeof GATE0_MODELS)[number]["id"];
export const GATE0_ROWS = [
 ["Charge-current limit and setpoint","SUPPORTED","UNVERIFIED"],
 ["Forced battery mode while mains is healthy","SUPPORTED","UNVERIFIED"],
 ["Telemetry","SUPPORTED","UNVERIFIED"],
 ["Local expiry and offline fallback","SUPPORTED","UNVERIFIED"],
 ["Authenticated command channel and device identity","SUPPORTED","UNVERIFIED"],
 ["Warranty sign-off","UNSUPPORTED","UNVERIFIED"]
] as const;
export const GATE0_MODEL = "Candidate OEM models";
