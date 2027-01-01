# راهنمای مجموعه‌ها

در Add Game و Edit، از Series یک مجموعه انتخاب کنید یا با Create new series نام تازه وارد کنید. No series عضویت بازی را حذف می‌کند. مقدار `seriesName` در `editedGames` یا `customGames` همان کاربر ذخیره می‌شود. رشته خالی یعنی خروج از مجموعه و نبودن این فیلد برای بازی مشترک یعنی استفاده از مقدار کاتالوگ. تغییرات فقط در پیش‌نویس محلی و خروجی همان کاربر هستند. برای ریمسترها می‌توان با `seriesYear` جایگاه نسخهٔ اصلی را در مجموعه حفظ کرد. سال نمایش داده‌شده از `year` می‌آید. برای نمونه Arkham City نسخهٔ ۲۰۱۶ پیش از Arkham Knight قرار می‌گیرد.

در نسخه فعلی فقط بازی‌های منتخب داخل آرشیو نمایش داده می‌شوند. فیلد `releases` اختیاری است.

در `db/games.json` هر مجموعه در `series` یک نام، شناسه‌های داخل آرشیو در `order` و فهرست آثار منتخب خارج از آرشیو در `releases` دارد. هنگام اضافه کردن یک قسمت به کاتالوگ مشترک، نام و سال آن را از `releases` بردارید و شناسه‌اش را به `order` اضافه کنید. ترتیب نمایش بر اساس سال انتشار نسخه است. ترتیب داستانی، بسته‌های الحاقی و تمام نسخه‌های فرعی مدنظر نیستند. برای Crash و Call of Duty شاخه‌های مسابقه‌ای و Black Ops انتخاب شده‌اند.

سال نسخه‌های بازسازی یا ریمستر ممکن است با بازی اصلی فرق کند. Nightreign ماجرایی مستقل در جهان Elden Ring است. عناوین راهنما وضعیت و امتیاز ندارند. سایت برای نمایش این داده‌ها به اینترنت نیاز ندارد.

## منابع بررسی مجموعه‌ها

- [God of War](https://www.playstation.com/en-us/god-of-war/) · [Sons of Sparta](https://blog.playstation.com/2026/02/12/god-of-war-greek-trilogy-remake-in-development-god-of-war-sons-of-sparta-out-now/)
- [Elden Ring Nightreign](https://www.bandainamcoent.com/games/nightreign)
- [Red Dead Revolver](https://www.rockstargames.com/games/reddeadrevolver) · [Red Dead Redemption](https://www.rockstargames.com/newswire/article/k49a5887k12a11/red-dead-redemption-official-cover-art-revealed.html)
- [Marvel’s Spider-Man](https://www.playstation.com/en-us/explore-marvels-spider-man/)
- [Resident Evil](https://game.capcom.com/residentevil/en/re-history.html) · [Requiem](https://store.captown.capcom.com/en/blogs/news/0000008)
- [Crash racing](https://en.wikipedia.org/wiki/Crash_Tag_Team_Racing) · [Nitro-Fueled](https://support.activision.com/crash-team-racing/articles/adventure-mode-in-crash-team-racing-nitro-fueled)
- [Batman Return to Arkham](https://dcgamessupport.wbgames.com/hc/en-us/articles/39980218923155-What-Is-Included-In-Batman-Return-to-Arkham)
- [Black Ops](https://www.callofduty.com/blog/2024/10/call-of-duty-black-ops-6-campaign-part-1-story-intel) · [Black Ops 7](https://www.callofduty.com/blog/2025/11/call-of-duty-black-ops-7-live-worldwide-play-now)
- [Vice City](https://www.rockstargames.com/games/ViceCity/) · [GTA VI](https://www.rockstargames.com/newswire/article/39akk424a9oo53/grand-theft-auto-vi-now-available)
- [Mortal Kombat 1](https://www.playstation.com/en-us/games/mortal-kombat-1/)
- [The Last of Us](https://www.playstation.com/en-us/the-last-of-us/)
- [Uncharted](https://www.playstation.com/en-us/uncharted/)
