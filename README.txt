TizenBrew Prime Video AdBlock Module (Mods)
==========================================

FILES INCLUDED:
- package.json  (TizenBrew `mods` manifest targeting https://www.primevideo.com/)
- index.js      (Optimized TV script: network ad-beacon filter, CSS sponsored-row
                 hider, and auto-mute + fast-forward ad-break handler)

HOW TO LOAD IN TIZENBREW:
1. Host these files in a GitHub repository (e.g. `yourusername/tizenbrew-primevideo-adblock`)
   OR publish/load them as a local/NPM TizenBrew module.
2. Open TizenBrew on your Samsung TV (QA55LS03AAKLXL) -> Module Manager -> Add Module
   -> enter your GitHub `username/repo` (or local server path).
3. Launch "Prime Video (AdBlock)" from TizenBrew.

REMOTE SHORTCUTS:
- Red button (ColorF0Red): Toggle AdBlock ON / OFF
- Green button (ColorF1Green): Switch between primevideo.com and amazon.in

NOTE ON LIMITATIONS:
- If your Prime Video account uses amazon.in instead of primevideo.com, you can
  press the Green remote button after launch or change `websiteURL` in package.json
  to "https://www.amazon.in/gp/video/storefront".
- Prime Video uses Widevine DRM and server-side ad insertion; if Tizen's web
  engine blocks DRM playback or locks playbackRate during ads on firmware 2310,
  no JavaScript mod can override that restriction.
