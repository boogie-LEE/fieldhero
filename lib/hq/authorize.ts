import "server-only";
import {createClient} from "@/lib/supabase/server";
import {notFound,redirect} from "next/navigation";
export async function requireFounder(requireMfa:boolean){
 if(process.env.FIELDHERO_HQ_MODE!=="1")notFound();
 const db=await createClient();
 const {data:{user},error}=await db.auth.getUser();
 if(error||!user)redirect("/hq/login");
 const member=await db.rpc("is_platform_admin_member");
 if(member.error||member.data!==true)redirect("/hq/denied");
 const aal=await db.auth.mfa.getAuthenticatorAssuranceLevel();
 if(requireMfa){
  if(aal.error||aal.data?.currentLevel!=="aal2")redirect("/hq/mfa");
  const admin=await db.rpc("is_platform_admin");
  if(admin.error||admin.data!==true)redirect("/hq/denied");
 }
 return {user,aal:aal.data?.currentLevel};
}
