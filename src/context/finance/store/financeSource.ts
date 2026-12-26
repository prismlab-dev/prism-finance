import { useCallback, useMemo } from "react";
import type { AppUser } from "../../../auth/appUser";
import type { CategorySeedKind } from "../snapshotNormalization/seedCategories";
import { loadCurrentFamilyContext } from "../../../supabase/family";
import { loadSupabaseFinanceData, saveSupabaseFinanceData } from "../../../supabase/finance";

/** De onde vem o livro: o pessoal do usuário ou o de uma equipe. */
export interface FinanceSource {
    /** Dono do livro: no da equipe, uid vira o id dela, separando cache local, fila, abas e Realtime. */
    user: AppUser | null;
    teamId: string | undefined;
    categorySeed: CategorySeedKind;
    loadFinanceData: (userId: string) => ReturnType<typeof loadSupabaseFinanceData>;
    saveFinanceData: typeof saveSupabaseFinanceData;
    loadCurrentFamily: typeof loadCurrentFamilyContext;
}

export function useFinanceSource(authUser: AppUser | null, teamId?: string): FinanceSource {
    const user = useMemo(() => (authUser && teamId ? { ...authUser, uid: teamId } : authUser), [authUser, teamId]);
    const loadFinanceData = useCallback((userId: string) => loadSupabaseFinanceData(userId, undefined, teamId), [teamId]);
    const saveFinanceData = useCallback<typeof saveSupabaseFinanceData>((params) => saveSupabaseFinanceData({ ...params, teamId }), [teamId]);
    const loadCurrentFamily = useCallback<typeof loadCurrentFamilyContext>(
        () => (teamId ? Promise.resolve({ family: null, sharedWishlists: [] }) : loadCurrentFamilyContext()),
        [teamId],
    );

    return useMemo(
        () => ({ user, teamId, categorySeed: teamId ? "team" : "personal", loadFinanceData, saveFinanceData, loadCurrentFamily }),
        [loadCurrentFamily, loadFinanceData, saveFinanceData, teamId, user],
    );
}
