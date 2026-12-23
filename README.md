# Madarsa App (database + Gmail)

## Computer par chalana
1. Node.js 22.13 ya naya install karein (nodejs.org).
2. ZIP ko Extract All karein.
3. start.bat par double click karein, pehli dafa server password banayein.

## Gmail lagana
1. Google Account > Security > 2-Step Verification on karein.
2. "App passwords" mein naya password banayein (16 harf).
3. env.example ki copy banayein, naam .env rakhein, apna Gmail aur app password likhein.

## Render par online
1. Saari files GitHub par upload karein (.env kabhi nahin).
2. Render > New Web Service. Build: npm install   Start: npm start
3. Environment: APP_PASSWORD, GMAIL_USER, GMAIL_APP_PASSWORD
4. ZAROORI: Disks mein disk add karein (mount path /var/data) aur DATA_DIR=/var/data rakhein.
   Warna har deploy par data mit jayega.

## Dhyan rahe
- Server password jis ke paas hai woh saara data dekh sakta hai. App ke andar ke PIN sirf screen ka role badalte hain.
- "Reset app" sirf phone/browser saaf karta hai, server ka data rehta hai.
