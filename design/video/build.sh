#!/bin/bash
set -e
cd "$(dirname "$0")"
D=..
C="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
slides=(
"img|../banner/showup-banner.png||This is ShowUp, an events app on Solana. Say you'll come. Then come."
"text|||Free events have a no-show problem. R S V Ps cost nothing, so people sign up and never come. Hosts over-order food, book rooms that are too big, and turn away people who would have come."
"shot|../web-event.png|Every RSVP has a deposit|On ShowUp, every R S V P has a small U S D C deposit. It's held in a vault owned by a Solana program, not by us."
"shot|../confirm-rsvp.png|Connect and confirm|You connect a wallet, like Phantom, Solflare, Seeker Connect, or Mobile Wallet Adapter on Android, and confirm the deposit."
"shot|../ticket.png|A ticket that keeps changing|Your ticket is a QR code that keeps changing, so a screenshot can't be passed around."
"shot|../door-scanner.png|Check-in, signed on-chain|At the door, the host's phone scans the ticket and signs the check-in on-chain."
"shot|../after-event.png|Show up, get paid|After the event, everyone who came gets their deposit back, plus a share of the no-shows' deposits. The protocol fee is capped at ten percent."
"shot|../profile.png|Your wristband is your reputation|Attendance builds an on-chain reputation, shown as a wristband colour. Trusted guests lock less. Flaky ones lock more."
"shot|../web-create.png|Import a Luma event in one click|Hosts can import an existing Luma event in one click with Firecrawl. Supabase stores only the text, and every write is checked against a wallet signature."
"end|||ShowUp is open source and live on Solana devnet. Show up, and it all comes back."
)
CSS='@font-face{font-family:Archivo;src:url(../html/fonts/archivo-latin-wdth-normal.woff2) format("woff2");font-weight:100 900;font-stretch:62% 125%}*{margin:0;box-sizing:border-box}body{width:1920px;height:1080px;background:#EEF0F5;font-family:Archivo;color:#17153B;overflow:hidden;display:flex;align-items:center}'
LOGO='<svg width="83" height="60" viewBox="-16 0 166 120"><path d="M80 14 H48 A38 38 0 0 0 48 106 H80" fill="none" stroke="#17153B" stroke-width="22"/><rect x="78" y="0" width="56" height="120" rx="14" fill="#FF6B2C"/><circle cx="104" cy="30" r="10" fill="#17153B"/></svg>'
rm -f list.txt
i=0
for s in "${slides[@]}"; do
  IFS='|' read -r kind img title line <<< "$s"
  n=$(printf %02d $i)
  case $kind in
    img) body="<img src=\"$img\" style=\"width:1920px;height:1080px\">";;
    text) body="<div style=\"padding:0 160px\"><div style=\"display:flex;gap:18px;align-items:center;font-size:40px;font-weight:800;font-stretch:125%\">$LOGO ShowUp</div><div style=\"margin-top:60px;font-size:96px;font-weight:800;font-stretch:112%;line-height:1.05\">40 people RSVP.<br>15 show up.</div><div style=\"margin-top:40px;font-size:40px;color:#55536F;max-width:1300px;line-height:1.4\">Free RSVPs cost nothing, so people sign up and never come. Hosts can't plan.</div></div>";;
    shot) body="<div style=\"width:760px;padding-left:140px\"><div style=\"display:flex;gap:16px;align-items:center;font-size:32px;font-weight:800;font-stretch:125%\">$LOGO ShowUp</div><div style=\"margin-top:56px;font-size:76px;font-weight:800;font-stretch:112%;line-height:1.05\">$title</div></div><div style=\"flex:1;height:1080px;display:flex;align-items:center;justify-content:center;padding:60px\"><img src=\"$img\" style=\"max-width:100%;max-height:960px;border-radius:28px;box-shadow:0 20px 60px rgba(23,21,59,.18)\"></div>";;
    end) body="<div style=\"padding:0 160px\"><div style=\"display:flex;gap:24px;align-items:center;font-size:110px;font-weight:800;font-stretch:125%\">$LOGO ShowUp</div><div style=\"margin-top:30px;font-size:56px;font-weight:700;font-stretch:112%\">Say you'll come. Then come.</div><div style=\"margin-top:70px;font-size:34px;color:#55536F;line-height:1.7\">Live on Solana devnet · Program <b style=\"color:#3A2BFF\">BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8</b><br>Open source (MIT) · github.com/aramkhx/ShowUp</div></div>";;
  esac
  echo "<!doctype html><html><head><meta charset=utf-8><style>$CSS</style></head><body>$body</body></html>" > s$n.html
  "$C" --headless=new --hide-scrollbars --window-size=1920,1080 --screenshot=$PWD/s$n.png file://$PWD/s$n.html 2>/dev/null
  say -v "${VOICE:-Samantha}" -r "${RATE:-185}" -o s$n.aiff "$line"
  dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 s$n.aiff)
  t=$(echo "$dur + 0.7" | bc)
  ffmpeg -y -loglevel error -loop 1 -i s$n.png -i s$n.aiff -t $t -af apad -vf "fps=30,format=yuv420p" -c:v libx264 -tune stillimage -c:a aac -ar 44100 -ac 2 seg$n.mp4
  echo "file 'seg$n.mp4'" >> list.txt
  i=$((i+1))
done
ffmpeg -y -loglevel error -f concat -safe 0 -i list.txt -c copy showup-demo.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 showup-demo.mp4
