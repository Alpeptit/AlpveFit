-- v36: AlpveFit tek kişilik bir koçluk hizmetidir; forumdaki resmî içerik hesabı "ekip" izlenimi vermesin.
-- Yalnız görünen ad değişir (kullanıcı adı, kimlik ve içerikler aynı kalır).
UPDATE users SET full_name = 'AlpveFit'
 WHERE email = 'forum-ekibi@alpvefit.invalid' AND full_name = 'AlpveFit Ekibi';
