//+------------------------------------------------------------------+
//                                              EALicenseValidator.mqh
//+------------------------------------------------------------------+
#property copyright "EA SaaS Platform"
#property version   "1.00"
#property link      "https://easaas.local"

// Konfigurasi API - ubah sesuai deployment
#inputs:
input string LicenseApiUrl = "https://api.easaas.local/v1/license/validate";
input string LicenseKey   = "EA-LIC-01ABCD23EFGH";   // Ganti per pelanggan
input int    ValidationIntervalSec = 300;             // Validasi ulang setiap 5 menit

// Variabel global
int    g_lastValidationTick = 0;
bool   g_licenseValid       = false;
string g_validationMessage  = "";
datetime g_licenseExpires   = 0;
int    g_maxAccounts        = 1;
int    g_retryCount         = 0;
const int g_maxRetries      = 3;

//+------------------------------------------------------------------+
//| Panggil di awal OnTick SEBELUM logika trading                    |
//+------------------------------------------------------------------+
bool LicenseValidate()
{
   // Hindari terlalu sering (rate limit sisi klien)
   if((GetTickCount() - g_lastValidationTick) < ValidationIntervalSec * 1000 && g_licenseValid)
      return g_licenseValid;

   g_lastValidationTick = GetTickCount();

   string postData = JSONSerializeLicenseRequest();
   string response = "";
   int attempts = 0;
   bool success = false;

   while(attempts < g_maxRetries && !success)
   {
      attempts++;
      g_retryCount = attempts;

      // Kirim permintaan POST ke API validasi
      int res = WebRequest(
         WEBREQUEST_POST,
         LicenseApiUrl,
         "Content-Type: application/json\r\n",
         postData,
         response
      );

      if(res > 0 && response.Length() > 0)
      {
         success = ParseLicenseResponse(response, g_licenseValid, g_validationMessage, g_licenseExpires, g_maxAccounts);
         if(success) break;
      }

      // Retry dengan backoff
      Sleep(2000 * attempts);
   }

   // Jika validasi gagal -> BLOCK TRADING
   if(!success || !g_licenseValid)
   {
      g_licenseValid = false;
      Print("[License] Validasi gagal: ", g_validationMessage);
      FileWriteLog("BLOCKED: " + g_validationMessage);
      return false;
   }

   Print("[License] Validasi berhasil. Expired: ", TimeToStr(g_licenseExpires, TIME_DATE|TIME_MINUTES));
   FileWriteLog("OK for account " + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN)));
   g_retryCount = 0;
   return true;
}

//+------------------------------------------------------------------+
//| Konstruksi payload JSON untuk request validasi                   |
//+------------------------------------------------------------------+
string JSONSerializeLicenseRequest()
{
   long login = AccountInfoInteger(ACCOUNT_LOGIN);
   string account = IntegerToString(login);
   string eaID = "550e8400-e29b-41d4-a716-446655440000"; // Sesuaikan dengan ID EA di database
   string version = MQLInfoString(MQL_VERSION);

   return "{\"license_key\":\"" + LicenseKey + "\"," +
          "\"account_number\":\"" + account + "\"," +
          "\"ea_id\":\"" + eaID + "\"," +
          "\"version\":\"" + version + "\"}";
}

//+------------------------------------------------------------------+
//| Parsing respons JSON dari server                                 |
//+------------------------------------------------------------------+
bool ParseLicenseResponse(string resp, bool &valid, string &msg, datetime &expires, int &maxAcc)
{
   // Validasi sederhana: cek keberadaan "success":true
   // Dalam produksi sebenarnya gunakan library JSON MQL5 yang robust
   if(StringFind(resp, "\"success\":true") < 0)
   {
      // Coba ekstrak pesan error
      int msgPos = StringFind(resp, "\"message\":\"");
      if(msgPos > 0)
      {
         msg = StringSubstr(resp, msgPos + 12, 200);
         int endPos = StringFind(msg, "\"");
         if(endPos > 0) msg = StringSubstr(msg, 0, endPos);
      }
      else
      {
         msg = "Respons server tidak valid";
      }
      valid = false;
      return false;
   }

   valid = true;
   msg = "License valid";

   // Ekstrak expires_at jika ada
   int expPos = StringFind(resp, "\"expires_at\":\"");
   if(expPos > 0)
   {
      string val = StringSubstr(resp, expPos + 14, 35);
      expires = StrToTime(val);
   }
   else
   {
      expires = 0; // Lifetime
   }

   // Ekstrak max_accounts
   int maxPos = StringFind(resp, "\"max_accounts\":");
   if(maxPos > 0)
   {
      string val = StringSubstr(resp, maxPos + 15, 5);
      maxAcc = StrToInteger(val);
   }
   else
   {
      maxAcc = 1;
   }

   return true;
}

//+------------------------------------------------------------------+
//| Konversi string waktu ke datetime                                |
//+------------------------------------------------------------------+
datetime StrToTime(string str)
{
   // Format: "2025-12-31T23:59:59Z"
   if(StringLen(str) < 19) return 0;

   int year   = StrToInteger(StringSubstr(str, 0, 4));
   int month  = StrToInteger(StringSubstr(str, 5, 2));
   int day    = StrToInteger(StringSubstr(str, 8, 2));
   int hour   = StrToInteger(StringSubstr(str, 11, 2));
   int minute = StrToInteger(StringSubstr(str, 14, 2));
   int second = StrToInteger(StringSubstr(str, 17, 2));

   return StructToTime(year, month, day, hour, minute, second, 0, 0, 0);
}

//+------------------------------------------------------------------+
//| Logging aktivitas lisensi ke file                                |
//+------------------------------------------------------------------+
void FileWriteLog(string message)
{
   int handle = FileOpen("license_log.csv", FILE_CSV|FILE_WRITE|FILE_COMMON|FILE_COMMON, ",");
   if(handle > 0)
   {
      string timestamp = TimeToStr(TimeCurrent(), TIME_DATE|TIME_SECONDS);
      FileWrite(handle, timestamp, message);
      FileClose(handle);
   }
}

//+------------------------------------------------------------------+
//| Contoh pemakaian di OnTick                                       |
//+------------------------------------------------------------------+
/*
void OnTick()
{
   // Validasi lisensi sebelum trading
   if(!LicenseValidate())
   {
      // Hentikan semua operasi trading
      return;
   }

   // Lanjutkan logika trading EA di sini...
   // Contoh: if(BuyCondition()) { OrderSend(...); }
}
*/

//+------------------------------------------------------------------+
//| Fungsi helper: konversi struktur waktu ke datetime               |
//+------------------------------------------------------------------+
datetime StructToTime(int y, int mo, int d, int h, int mi, int s, int ds, int dw, int isdst)
{
   MqlDateTime dt;
   dt.year   = y;
   dt.mon    = mo;
   dt.day    = d;
   dt.hour   = h;
   dt.min    = mi;
   dt.sec    = s;
   dt.day_of_week = dw;
   dt.is_dst = isdst;
   return StructToTime(dt);
}