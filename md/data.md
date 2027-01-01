# راهنمای db/games.json

ویرایش دستی یک فایل کافی است. games اطلاعات مشترک بازی‌ها و library اطلاعات هر کاربر را نگه می‌دارد. پروفایل اول ebi و دوم dobby است. avatar اختیاری است. پلتفرم‌ها قابل گسترش‌اند.

| وضعیت | معنی |
|---|---|
| Playing | در حال اجرا |
| Completed | تموم شده |
| Not Started | قصد بازی در آینده |
| Dropped | رها شده، ابتدا برای هر دو کاربر خالی |

نبود رکورد یعنی بازی در فهرست این کاربر نیست. امتیازهای Excellent، Good، Average و Poor به ترتیب عالی، خوب، متوسط و ضعیف‌اند. مقدار null یعنی بدون امتیاز. تاریخ‌ها میلادی و به شکل YYYY-MM-DD هستند.

## مثال فرضی برای نمایش ساختار
```json
{
  "platforms": ["PS4", "PS5", "PC"],
  "users": [{"id":"ebi","name":"ebi","avatar":null},{"id":"dobby","name":"dobby","avatar":null}],
  "games": [
    {"id":"a","title":"Game A","description":"","year":null,"background":null,"cover":"Image/covers/a.webp","platforms":["PS4","PC"],"genres":["Action","Adventure"]},
    {"id":"b","title":"Game B","description":"","year":null,"background":null,"cover":null,"platforms":["PS5"],"genres":["Action"]}
  ],
  "library": [
    {"userId":"ebi","gameId":"a","platform":"PS4","status":"Completed","finishedAt":null,"rating":"Excellent"},
    {"userId":"dobby","gameId":"a","platform":"PC","status":"Playing","finishedAt":null,"rating":null},
    {"userId":"ebi","gameId":"b","platform":"PS5","status":"Not Started","finishedAt":null,"rating":null}
  ],
  "series": [{"name":"Example","order":["a","b"]}]
}
```


## شروع ثبت بازی‌ها

فهرست games مشترک است. برای هر ترکیب کاربر و بازی فقط یک رکورد به آرایه library اضافه کنید. نمونه برای فعال کردن بنر با بازی God of War در پروفایل اول، در صورت مطابقت با واقعیت:

```json
{"userId":"ebi","gameId":"gow","platform":"PS4","status":"Playing","rating":null,"finishedAt":null}
```

شناسه بازی را از id در games بردارید. سپس صفحه را تازه کنید. بازی‌های بدون رکورد در All games برای هر دو پروفایل قابل مشاهده‌اند اما در آمار شخصی محاسبه نمی‌شوند. برچسب کارتِ بدون رکورد اولین پلتفرم ثبت‌شده برای عنوان را نشان می‌دهد.
