export const androidRelease={version:"1.0.1",tag:"android-v1.0.1-test",apk:"fieldhero-1.0.1-test.apk",minAndroid:"7.0",versionCode:2,releasePage:"https://github.com/boogie-LEE/fieldhero/releases/tag/android-v1.0.1-test",downloadPage:"https://fieldhero-drab.vercel.app/download"} as const;
export const apkURL="https://github.com/boogie-LEE/fieldhero/releases/download/"+androidRelease.tag+"/"+androidRelease.apk;
export const checksumURL=apkURL+".sha256";
