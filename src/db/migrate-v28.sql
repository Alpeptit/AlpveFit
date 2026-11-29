-- v28: kişisel bilgilerde cinsiyet için "Belirtmek istemiyorum" seçeneği.
ALTER TABLE member_profiles DROP CONSTRAINT IF EXISTS member_profiles_gender_check;
ALTER TABLE member_profiles ADD CONSTRAINT member_profiles_gender_check CHECK (gender IS NULL OR gender IN ('female', 'male', 'unspecified'));
