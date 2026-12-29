# How aviation weather moves through WIS2, eDIS and AFTN/AMHS, and what T2I should do about it

> Index: [README.md](README.md) · [ops-contract.md](ops-contract.md) · [integration-contract.md](integration-contract.md) · [product-requirements.md](product-requirements.md)
> Last updated: 2026-12-05
>
> **Ship-list note.** Multi-database upload, WIS2 publish, eDIS IWXXM, and AMHS/SWIM/AFS adapter product features (F16–F19) are **Superseded** for the current rebaseline (FR drop M1). This document is still normative for exchange posture, AMHS-ready IWXXM emit rules, and future connector design. It does not re-authorize shipping those drawers as primary scope. The preparation pages (Dissemination, WIS2 setup) are removed too (FR-102, D-037); WIS2 can come back later as new work.

For IWXXM, the only channel that ICAO recognises for international operational exchange is AMHS (Extended service, with File Transfer Body Part). WIS2 is a supplementary, aviation-use-only WMO channel. eDIS (the US National Weather Service's eMail Data Input System) is a documented TAC route into the Washington gateway, but it has no documented IWXXM ingest. T2I should therefore produce standards-compliant IWXXM bulletins and hand them to each State's AMHS, publish to WIS2box as a secondary output, and keep eDIS only as a TAC/backup path until NWS confirms otherwise in writing.

## TL;DR

- **AMHS is the official route for IWXXM; WIS2 is not.** The ICAO APAC ROBEX Handbook (19th ed., February 2026) states that "IWXXM cannot be exchanged over the AFTN due to the character set included in IWXXM", and IWXXM must use Extended AMHS with FTBP. The WMO expert team on WIS2 decided that "ICAO SWIM is always the official mechanism" for aeronautical data, and that WIS2 "provides a supplementary dissemination channel… only for aviation use."
- **"EIDS" is eDIS/EDIS: the NWS eMail Data Input System.** It is run by the NWS Telecommunication Gateway (RTH Washington / NCEP Central Operations), not the FAA. It accepts WMO-headed bulletins by email and routes them by abbreviated heading to the GTS and the Washington IROG/RODB, which sends them on over AFS/AMHS. NWS's own page says input is "ALPHANUMERIC ONLY", and no source says it accepts IWXXM. ICAO NACC now formally treats it as a backup to AMHS/AFTN. No phase-out has been announced.
- **Timeline pressure is real.** IWXXM has been an Annex 3 Standard since November 2020. Amendment 83 (applicable November 2027) embeds the removal of TAC as a Standard from November 2030. WIS2 has been operational since 1 January 2025, with GTS decommissioning planned by 2033. A CMO-hosted regional translation service is consistent with ICAO "Translation Centre" guidance, but only if it is under formal agreements and has an FTBP-capable AMHS outlet. Pushing to CMO's WIS2box alone does not satisfy Annex 3.

## Key Findings

1. **What "EIDS" is.** It is the NWS **eMail Data Input System (EDIS)**. Some NWS pages also call it the "Email Data Ingest Service". It lets "designated meteorological data providers… input weather bulletins to the National Weather Service Telecommunication Gateway (NWSTG) — also known as the Regional Telecommunication Hub (RTH), via eMail." NCEP Central Operations lists it as an NWSTG application, and NWS calls it "a legacy service". It is not an FAA system and not a CMO system.
2. **eDIS is a GTS/OPMET on-ramp, not an AFS node.** Messages are routed "as determined by the routing established for the WMO abbreviated heading you used", and headings must be pre-registered in the NWS switching directory. A US information paper at ICAO NACC MET/TF/3 (IP/04, November 2025) describes EDIS as the way meteorological offices "can send their OPMET to the Washington IROG via email… for some, it might be the only way." MET/TF/3 then adopted EDIS as a **backup** for AMHS/AFTN interruptions.
3. **eDIS and IWXXM: no documented support, and a conflict to resolve.** The NWS EDIS page states "All input is ALPHANUMERIC ONLY in the current version", requires .txt attachments, and requires NNNN termination. A 2015 RTH-Washington advisory, however, says EDIS was "modified to accept WMO bulletins as email attachments in either text or binary format effective 29 April 2015". That explains how one CMO office already sends BUFR through eDIS. Neither source mentions XML or the IWXXM L-series headings. A fragment of the MET/TF/3 summary appears to link EDIS with "incorporation of IWXXM bulletins". Do not route IWXXM through eDIS until NWS confirms it.
4. **WIS2 architecture.** WIS2 Nodes (for example a WIS2box) publish data over HTTP(S) and send WIS2 Notification Messages (GeoJSON) via MQTT to Global Brokers. Global Caches copy *core* data. Global Discovery Catalogues index WCMP2 metadata records. A Global Monitor tracks metrics. Topics follow `origin/a/wis2/{centre-id}/data/{core|recommended}/{discipline}/…`. WIS2 went operational on **1 January 2025**. WMO's "Guidance on transition from GTS/WIS1 to WIS2" states that "Migration to WIS2 is planned to occur between 2025 and 2030, with an expected progress rate of up to 90%. The GTS is planned to be decommissioned by **2033**."
5. **Aviation in WIS2 is allowed, restricted and supplementary.** The WIS2 Cookbook recipe (added December 2025) requires aviation data to be published as **recommended** (not core) data, with a licence stating "Air Navigation Use Only". Recommended data "are not cached within WIS2 by the Global Caches". Example topic: `origin/a/wis2/{centre-id}/data/recommended/weather/aviation/metar`. Canada's ECCC already publishes "TAF (IWXXM)" on WIS2. The WIS2 Guide's aviation interface is a **one-way WIS2→SWIM gateway**, not a WIS2→AFTN/AMHS gateway.
6. **Topic gap.** As of T2I's own October 2026 audit (PR #1360), the aviation topic leaves in the WMO registry are only **metar, taf and qvaci**. There are no leaves for SPECI, SIGMET or AIRMET. This explains the unnamed office's observation that "SPECI/AIRMET… go via eDIS only, not WIS2."
7. **WIS2-to-GTS gateways do not help new IWXXM.** The CMA and UK Met Office gateways republish WIS2 data on the GTS only when the notification carries a `gts` property (`ttaaii`, `cccc`). WMO says "Only data that have been already published in GTS are concerned by this gateway. New data will be available only on WIS2." Even if republished, data on the WMO GTS does not equal delivery over ICAO's AFS.
8. **IWXXM transport rules.** IWXXM goes as an FTBP attachment over Extended AMHS. The message contains exactly one body part. On size, the ICAO APAC IWXXM FAQs (3rd ed., March 2025), citing the IWXXM Guidelines, state that the "AMHS network should support the transfer of IWXXM messages with a maximum file size of 4 MB, including FTBP of up to 2 MB". The filename is `A_TTAAiiCCCCYYGGgg[BBB]_C_CCCC_yyyyMMddhhmmss.xml.gz`. The T1T2 codes are LA (METAR), LP (SPECI), LC/LT (short/long TAF), LS (SIGMET), LV (VA SIGMET), LY (TC SIGMET), LW (AIRMET), LU/LK/LN (advisories). **NNNN is an AFTN/TAC end-of-message signal. It must never be added to IWXXM XML.**
9. **ICAO NACC status (December 2025 to July 2026).** CMO told MET/TF/3 that "Many Caribbean States rely on the National Weather Service EDIS to exchange aviation data", that "3 CMO Members issue IWXXM", and that "Most CMO NMHSs use AFTN." It also said that "CMO HQ and ROC London discussed provision of regional TAC → IWXXM translation support", initially for British Overseas Territories. MET/TF/3 noted that the Washington IROG "currently only maintains tables for TAC" and expected IWXXM send/receive capability "by early 2026". The 2026 work programme includes "proposing a temporary TAC→IWXXM translation service."

## Details

### 1. eDIS: how it works today

- **Operator:** NWS Telecommunication Gateway (NWSTG), the RTH Washington GTS switch, under NCEP Central Operations / NWS Office of Dissemination. The ISCS Program Office handles access for WMO RA-IV users. To get access you email the TOC Data Management Group with "EDIS INPUT REQUEST" and receive a submission address. A 2016 service change moved EDIS to a new address with PIN-based re-registration.
- **Submission format:** a standard WMO bulletin, with heading `T1T2A1A2ii CCCC YYGGgg [BBB]` followed by the text. It can go in the email body or in one to five .txt attachments, with the subject "EDIS Message Input". In the email body, each message ends with NNNN. Per the 2015 advisory, attachments need no NNNN ("in fact NNNN is inappropriate in almost all cases"), and binary attachments are allowed.
- **Routing:** NWSTG validates the heading against its switching directory and distributes it worldwide according to that heading's GTS routing. For OPMET, the Washington IROG/RODB processes it "like a normal OPMET message received via AFTN/AMHS" (MET/TF/3 IP/03) and sends it on over AFS/AMHS. This is why a Caribbean METAR sent by eDIS ends up in the Washington ROC/RODB and global OPMET databanks.
- **Status:** NWS's "Future Needs of IDP" plan lists EDIS as resourced for migration to private cloud, which suggests it will continue. A FAA/USGS/NWS presentation at MET/TF/4 (P/03, 28 July 2026) still offered eDIS to States "that do not have access to the AFS/AMHS", for example for VONA. No retirement or WIS2 replacement has been announced. The unnamed office's statement that "eDIS is to be phased out" seems to reflect its *own* plan to move to WIS2, not an NWS decision.
- **IWXXM:** undocumented. The MET/TF/4 VONA presentation gives the IWXXM heading form (`LMAK01 PAVO`) but does not say IWXXM can be submitted via eDIS.

### 2. WIS2: architecture and transition

| Component | Role | Operational providers (examples) |
|---|---|---|
| WIS2 Node / WIS2box | Publishes data over HTTP(S), sends MQTT notifications, publishes WCMP2 metadata | National NMHSs (Belize, T&T `tt-trin-met`, TCI, Montserrat, CMO) |
| Global Broker | Re-publishes notifications from all nodes (MQTT) | Four, per WMO's "WIS 2.0 Global Services" page: INMET (Brazil), China Meteorological Administration, Météo-France, NOAA/NWS |
| Global Cache | Caches **core** data (not recommended/aviation) | CMA; Met Office + NOAA/NWS |
| Global Discovery Catalogue | Searchable WCMP2 catalogue | Per WMO's Global Services page, operational since 1 January 2025: Meteorological Service of Canada, China Meteorological Administration, Deutscher Wetterdienst (Germany) |
| GTS-to-WIS2 gateway | All GTS data to WIS2 (topic built from the AHL) | DWD, JMA |
| WIS2-to-GTS gateway | WIS2 data **with gts properties** to GTS | CMA, UK Met Office |

Trinidad and Tobago's node is already going through WIS2-to-GTS testing (surface and upper-air headers in October 2026, coordinated with GISC Washington). This is the path for synoptic data. It does not cover aviation.

### 3. Aviation (TAC vs IWXXM) in WIS2

- **Format:** WIS2 does not care about format. Any file can be published. The Guide expects IWXXM for anything destined for SWIM. TAC METARs could technically be published, but there is no aviation consumer for them. The WIS2 Guide also notes that WIS2 publishes individual resources and "does not group data resources into bulletins." That clashes with the bulletin-based (COLLECT) IWXXM used on AMHS. T2I should decide whether to publish single reports or bulletins (see Recommendations).
- **Policy:** aviation data on WIS2 is "always recommended and should be accompanied by an appropriate license referring to ICAO". The wis2box-webapp automatically sets the policy to recommended for any `aviation` sub-topic.
- **Regulatory standing:** WMO's ET-W2IT (29 September 2025) stated that "ICAO SWIM is always the official mechanism to share aeronautical meteorology data. If used, WIS2 provides a supplementary dissemination channel." Publishing to WIS2 therefore does **not** meet a State's Annex 3 obligation to exchange IWXXM internationally. A WIS2 issue makes the same point: data on WIS2 aviation topics is not "automatically picked up by ICAO."

### 4. WIS2box: what a "push from T2I" looks like

- **Ingest:** wis2box is triggered by files arriving in the MinIO (S3-compatible) bucket `wis2box-incoming`. The path must match a dataset's metadata identifier or topic, for example `{centre-id}/data/recommended/weather/aviation/metar/`. Upload options are the MinIO UI, S3 clients (boto3/minio with the `WIS2BOX_STORAGE_USERNAME/PASSWORD` credentials), SFTP, or the remote Nginx proxy for `wis2box-incoming`.
- **Plugins:** there is no IWXXM-specific plugin. The **Universal** plugin ("publish data without any transformation or data validation") passes the IWXXM file through as it is, matched by file extension and pattern. The surface plugins (CSV/FM-12/BUFR→BUFR) are not relevant here.
- **Dataset setup:** create a dataset in the webapp with WMO Data Policy = recommended, a licence URL (it can be hosted on the wis2box itself), and sub-discipline topic `aviation/metar` or `aviation/taf`.
- **GTS headers:** wis2box can attach `gts` properties through `gts_headers_mapping.csv`. This only matters for data that already has a GTS heading.
- **Implication for T2I:** a "WIS2box connector" is just an authenticated S3 PUT of `.xml` files to the right path, plus a one-off dataset and licence setup per country. Credentials must be scoped and stored securely: the storage password is effectively a node-admin credential.

### 5. ICAO requirements and timeline

| Date | Milestone |
|---|---|
| Nov 2016 (Amd 77) | IWXXM exchange becomes a Recommended Practice |
| **Nov 2020 (Amd 79)** | IWXXM exchange becomes a **Standard** |
| Nov 2025 (Amd 82) | New Annex 3/PANS-MET structure; QVA introduced |
| Nov 2027 (Amd 83) | Applicable; embeds the TAC-removal date |
| **Nov 2030** | TAC no longer a Standard; "global information exchange… will no longer include TAC information over AFTN (or AMHS Basic service connections)" |
| 2025–2030 / 2033 | WIS2 migration "between 2025 and 2030, with an expected progress rate of up to 90%"; GTS "planned to be decommissioned by 2033" (WMO transition guidance) |

Note: an IFATCA summary of the METP says TAC "was originally scheduled to be retired in 2026 but the date was moved to 2030." Older ICAO FAQ drafts showed 2029. The current authoritative date is **November 2030**.

### 6. Translation centres: precedents for CMO

- ICAO's *Guidelines for the Implementation of OPMET Data Exchange using IWXXM* (5th ed.) define a **Data Translation Centre** that "converts TAC data into IWXXM on behalf of their State and/or another State", under a bilateral or regional agreement. The translation centre and time must be recorded in the XML. Its prerequisites include "an AMHS enabled AFS Centre supporting FTBP" and a "bulletin compilation (collection) capability". A databank (RODB) itself "shall not translate".
- **Precedents:** Hong Kong's paper to ICAO APAC MET SG/30 (WP/25, 20–24 July 2026) states that "ROC Hong Kong also provides TAC-to-IWXXM translation services for OPMET data of Philippine aerodromes based on a bilateral agreement". It reports a METAR timeliness lapse "caused by a temporary interruption in the TAC-to-IWXXM translation services on 8 November 2025", now "fully resolved", which is a useful warning about operational risk. The Brussels RODB (NetSys) supports TAC→IWXXM "allowing Brussels to serve as a translation centre." CMO itself told MET/TF/3 that ROC London "provides TAC → IWXXM conversion… for States unable to generate IWXXM" and that CMO HQ and ROC London discussed regional translation, "initially to assist British Overseas Territories. Extend to other CMO Members if required." Turks & Caicos and Montserrat are British Overseas Territories, so they may already fall under that track.
- **Rule:** IWXXM→TAC back-translation is "not permitted when the original TAC from the source is available."

### 7. The COCESNA TopSky conflict

- **For capability:** Thales markets TopSky-AIS as "compliant with the new standards including SNOWTAM and IWXXM". COCESNA took part in ICAO-led "interoperability tests for the exchange of OPMET data IWXXM over AMHS: Cuba – COCESNA" (NACC/WG/10, September 2025).
- **Against operational use in Belize:** a Thales press release on COCESNA's later AMHS/AIM modernisation contract describes IWXXM processing as a *future* result. No MET/TF/4 paper was found stating that TopSky-AIS processes IWXXM operationally. The ICAO NACC AMHS presentation at MET/TF/4 says "EXTENDED ≠ OPERATIONAL IWXXM" and that the originating UA, MTA, link, receiving MTA and UA "must support FTBP."
- **Most likely reconciliation:** COCESNA's core AMHS can carry FTBP, which was proven in tests. The Belize Civil Aviation Department's terminal and configuration, and the absence of an IWXXM *generator*, mean the Honduran expert's statement is true for Belize's local setup. The working paper the user cited could not be located. Ask COCESNA directly whether Belize's UA is FTBP-enabled and whether an IWXXM file could be injected.

## Comparison: WIS2 vs eDIS vs AFTN/AMHS

| | **WIS2 (WIS2box)** | **eDIS (NWS EDIS)** | **AFTN** | **AMHS (Extended/FTBP)** |
|---|---|---|---|---|
| Owner | WMO; national nodes | NWS NWSTG / RTH Washington | ICAO AFS; national ANSP | ICAO AFS; national ANSP (e.g., COCESNA, TTCAA) |
| Transport | HTTPS + MQTT pub/sub | SMTP email | Legacy character-oriented teletype | X.400 over ATN/IP |
| TAC | Technically yes; no aviation consumer | **Yes (primary use)** | Yes (with NNNN) | Yes (text body part) |
| IWXXM | Yes (any file; ECCC already does) | **Not documented** ("alphanumeric only") | **No** | **Yes — the official route** |
| Reaches Washington ROC/RODB? | No direct path | Yes, via Washington IROG | Yes | Yes (Washington IROG IWXXM capability expected 2026) |
| Satisfies Annex 3 international exchange? | **No** — supplementary, aviation-use-only | As a backup/contingency feed of TAC (MET/TF/3) | TAC only, until Nov 2030 | **Yes** |
| SPECI/AIRMET | No topic leaves yet | Yes (by heading) | Yes | Yes (LP/LW) |
| Future | Grows; GTS off by 2033; WIS2→SWIM gateway | No announced end; legacy | Removed for international OPMET after Nov 2030 | Bridge to SWIM (AMQP/HTTP) after 2030 |

## Recommendations for T2I and the CMO setup

1. **Make "AMHS-ready IWXXM bulletins" T2I's main dissemination output.** Emit COLLECT bulletins with correct L-series headings (LA, LP, LC/LT, LS/LV/LY, LW), the GTS file name `A_…_C_CCCC_….xml.gz`, and translation metadata when translating on behalf of another State. Deliver them by file drop or API to each State's AMHS user agent or MET–AMHS gateway, operated by the civil aviation authority or ANSP. T2I should not try to *be* an AMHS. Its job is to make the file that AMHS carries.
2. **Ship a WIS2box connector, but label it supplementary.** Implement an S3 upload to `wis2box-incoming/{centre-id}/data/recommended/weather/aviation/{metar|taf}/`. Provide a dataset/licence template (recommended policy, "Air Navigation Use Only"). Publish single-report IWXXM for METAR and TAF only. This meets Belize's request. Tell users clearly that it does not fulfil ICAO exchange obligations and that SPECI/SIGMET/AIRMET have no topic yet. T2I should also raise the missing topic leaves with WMO (wis2-topic-hierarchy).
3. **Keep eDIS as a TAC path only.** T2I can generate eDIS-ready TAC bulletins (heading, body, NNNN rules for body vs attachment) as a backup output, matching MET/TF/3's backup role. Do not send IWXXM via eDIS until NWS TOC Data Management confirms it in writing. The MET/TF/4 contacts for eDIS/RODB questions are Michael Graf and Holly Uhlenhake (NOAA).
4. **Refuse to add NNNN to IWXXM.** Turks & Caicos' request most likely comes from AFTN habit. NNNN would corrupt the XML, and FTBP files need no AFTN terminator. If their switch needs NNNN, that requirement belongs to the TAC copy only.
5. **Redesign the "CMO as regional translator" model so it is compliant.** States sending TAC to CMO's WIS2box is fine as an *ingest* path. But the translated IWXXM must leave CMO via an FTBP-capable AMHS outlet (CMO's own access, a partner COM centre, or ROC London/Washington), under formal translation agreements with each State. Do not take the WIS2box route alone. Coordinate with (a) the CMO–ROC London track for British Overseas Territories and (b) the NACC MET/TF "temporary TAC→IWXXM translation service" so CMO is not running a parallel or competing scheme. Plan for 24/7 availability: the Hong Kong outage shows how translation failures show up as State-level timeliness deficiencies.
6. **Fix internal messaging.** The AMS 2027 abstract draft says TAC is "scheduled for discontinuation no later than 2029". Change this to November 2030 (Amendment 83 embedded date), and note that States may still produce TAC nationally after that date.

## Caveats and open questions

- **eDIS and IWXXM:** the NWS "alphanumeric only" page conflicts with the 2015 binary-attachment advisory and with a truncated MET/TF/3 fragment linking EDIS and IWXXM bulletins. Only NWS can settle this.
- **COCESNA TopSky:** the cited MET/TF/4 working paper was not found. Treat the capability as unconfirmed for Belize until COCESNA confirms end-to-end FTBP.
- **Washington IROG IWXXM readiness:** MET/TF/3 expected it "by early 2026". No confirmation that it went live was found.
- **Trinidad & Tobago KRONOS (IDS AirNav):** no public documentation of its IWXXM converter was found. The audit finding comes only from the discovery call.
- **WIS2 aviation topics** may be extended. Check the WMO Codes Registry before building SPECI/SIGMET/AIRMET publishing.
- Several ICAO documents could be read only through search snippets because icao.int blocked direct fetching. Quoted text is verbatim from those snippets, but the surrounding context was not verified.
