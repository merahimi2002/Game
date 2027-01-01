# راهنمای فایل‌های Games

- [db/games.json](../db/games.json) برای مشخصات مشترک بازی‌ها، پلتفرم‌ها، ترتیب مجموعه‌ها و فهرست نام و تصویر پروفایل‌هاست.
- [db/users/ebi.json](../db/users/ebi.json) و [db/users/dobby.json](../db/users/dobby.json) سوابق هر نفر را جدا نگه می‌دارند. برای تغییر وضعیت یا امتیاز، فقط فایل همان نفر لازم است.

## نمونه فایل کاربر

```json
{
  "userId": "ebi",
  "library": [
    {
      "gameId": "gow",
      "platform": "PS4",
      "status": "Completed",
      "rating": "Excellent",
      "finishedAt": "2025-03-21"
    }
  ]
}
```

- هر gameId باید به یک بازی در کاتالوگ اشاره کند و در هر فایل کاربر یکتا باشد. نبود رکورد به معنی Unassigned است.
- وضعیت‌های مجاز Playing، Completed، Not Started، Dropped و Download هستند.
- امتیاز Excellent، Good، Average، Fair و Poor به ترتیب معادل ۵، ۴، ۳، ۲ و ۱ ستاره است. برای امتیاز نامشخص null بگذارید.
- تاریخ پایان به شکل میلادی YYYY-MM-DD، فقط سال YYYY یا null است.
- برای افزودن پروفایل، یک عضو با id یکتا، name و avatar اختیاری به users کاتالوگ اضافه کنید. یک فایل همنام id در db/users با userId یکسان و library خالی بسازید.
- در نسخه عمومی همه فایل‌ها قابل مشاهده‌اند. جداسازی فایل‌ها برای سهولت ویرایش است.
پروفایل پیش‌فرض [gust](../db/users/gust.json) داده‌های نمونه دارد. انتخاب کاربر در localStorage با کلید games:user ذخیره می‌شود. لینک دارای پارامتر معتبر user اولویت دارد.
