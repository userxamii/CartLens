# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## ⚠️ Expo Go is NOT supported

This project uses `@react-native-ml-kit/text-recognition` for on-device OCR price detection. This package includes a native module (Google ML Kit) that **cannot run inside Expo Go**.

You must use a **development build** to run this app:

```bash
# Generate native project files (already done — android/ exists)
npx expo prebuild

# Run on Android with a development build
npx expo run:android

# Run on iOS with a development build
npx expo run:ios
```

Do **not** use `npx expo start` and scan the QR code with the Expo Go app — the OCR feature will crash at runtime because the native module will not be available.

See the [Expo development builds documentation](https://docs.expo.dev/develop/development-builds/introduction/) for more details.

---

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/) ← **required for OCR feature**
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- ~~[Expo Go](https://expo.dev/go)~~ — **not supported** (native OCR module is incompatible)

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
