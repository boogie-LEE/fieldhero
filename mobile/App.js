import React,{useState} from "react";
import {SafeAreaView,StatusBar,View,Text,ActivityIndicator,Pressable,Linking,StyleSheet} from "react-native";
import {WebView} from "react-native-webview";
const origin="https://fieldhero-drab.vercel.app";
export default function App(){
 const [failed,setFailed]=useState(false);
 const [attempt,setAttempt]=useState(0);
 return <SafeAreaView style={styles.root}><StatusBar barStyle="dark-content"/>{failed?<View style={styles.center}><Text style={styles.title}>Connection unavailable</Text><Text>Reconnect to open your FieldHero workspace.</Text><Pressable style={styles.button} onPress={()=>{setFailed(false);setAttempt(x=>x+1)}}><Text style={{color:"white"}}>Retry</Text></Pressable></View>:<WebView key={attempt} source={{uri:origin}} originWhitelist={["https://*"]} startInLoadingState renderLoading={()=> <View style={styles.loading}><ActivityIndicator color="#2563eb" size="large"/></View>} onError={()=>setFailed(true)} onShouldStartLoadWithRequest={r=>{try{const u=new URL(r.url);if(u.origin===origin)return true;if(u.protocol==="https:"||u.protocol==="mailto:")void Linking.openURL(r.url).catch(()=>{});return false;}catch{return false;}}} javaScriptEnabled domStorageEnabled mixedContentMode="never" allowFileAccess={false} thirdPartyCookiesEnabled={false}/>}</SafeAreaView>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:"#f8fafc"},center:{flex:1,justifyContent:"center",alignItems:"center",padding:24,gap:16},title:{fontSize:22,fontWeight:"bold"},button:{backgroundColor:"#2563eb",padding:16,borderRadius:10},loading:{...StyleSheet.absoluteFillObject,justifyContent:"center",backgroundColor:"#f8fafc"}});
