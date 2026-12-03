import { supabase } from "@/integrations/supabase/client";

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getSessionUser() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) throw error;
  return session?.user ?? null;
}

export async function signUpWithGroup(params: {
  email: string;
  password: string;
  name: string;
  position: string;
  mode: "create" | "join";
  groupName?: string | undefined;
  inviteCode?: string | undefined;
}) {
  const { data, error: signUpError } = await supabase.auth.signUp({
    email: params.email,
    password: params.password,
    options: {
      data: {
        name: params.name,
        onboarding: params.mode,
        group_name: params.groupName || "",
        invite_code: params.inviteCode || "",
      },
    },
  });
  if (signUpError || !data.user) throw signUpError || new Error("Erro ao criar conta de usuário.");

  const { error: profileError } = await supabase
    .from("profiles")
    .update({ primary_position: params.position as "goalkeeper" | "defender" | "midfielder" | "forward" })
    .eq("id", data.user.id);
  if (profileError) throw profileError;

  const { error: rpcError } = await supabase.rpc("complete_onboarding");
  if (rpcError) throw rpcError;
  return data.user;
}
