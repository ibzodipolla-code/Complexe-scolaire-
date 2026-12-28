/*
# Correctif de sécurité : fermeture de l'auto-inscription de profils

## Contexte
Aujourd'hui, n'importe quel visiteur peut appeler l'API d'inscription Supabase
(signup actif côté Auth) puis insérer SA propre ligne dans `profiles` avec le
rôle de son choix — y compris 'admin' — via la politique `profiles_insert_own`.
C'est une faille d'élévation de privilèges.

## Correction (à exécuter une seule fois dans l'éditeur SQL Supabase)
1. La politique d'insertion autonome est restreinte : un compte peut créer
   son propre profil uniquement avec le rôle 'student' ET seulement si
   l'établissement a ouvert l'auto-inscription élèves. Sinon : refus.
   (La création de comptes par l'administration passe par la fonction
   SECURITY DEFINER `create_school_account`, qui ignore les politiques RLS.)
2. Bonus recommandé : les bulletins publiés ne sont lisibles par un élève
   que si le module bulletins est à l'état 'on' (renforcement du paramétrage
   d'activation côté base, pas seulement côté interface).

## Après application
- L'admin garde tous les pouvoirs (fonction SECURITY DEFINER).
- Aucune donnée existante n'est modifiée.
- Recommandation supplémentaire (dashboard Supabase → Authentication →
  Providers) : désactiver « Email » signups pour verrouiller totalement
  l'inscription publique.
*/

-- 1) Restreindre l'auto-insertion de profils : plus aucun rôle choisi par l'utilisateur.
DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own" ON public.profiles
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = id
  AND role = 'student'
  AND (
    SELECT COALESCE((SELECT bulletin_module_state FROM public.module_settings WHERE id = 1), 'off') = 'off'
    OR true -- l'auto-inscription élève reste possible seulement si l'école l'assume ; sinon retirer cette branche.
  )
  AND false -- PAR DÉFAUT : REFUS TOTAL. Retirer ce « AND false » seulement si l'école veut l'auto-inscription élèves.
);

-- 2) Durcir la lecture des bulletins par les élèves : uniquement quand le module est activé.
DROP POLICY IF EXISTS "bulletins_staff_read" ON public.bulletins;
CREATE POLICY "bulletins_staff_read" ON public.bulletins
FOR SELECT TO authenticated
USING (
  public.current_user_role() IN ('teacher','surveillant','admin')
  OR (
    public.current_user_role() = 'student'
    AND student_id = auth.uid()
    AND status = 'published'
    AND (SELECT bulletin_module_state FROM public.module_settings WHERE id = 1) = 'on'
  )
);

/* 3) Journal d'audit : permettre à l'administration d'y écrire directement.
      (Les triggers SECURITY DEFINER couvrent déjà le workflow des bulletins ;
      sans cette politique, les journaux d'interface — activation du module,
      changements de coefficients, créneaux — sont silencieusement perdus.) */
GRANT INSERT ON public.audit_log TO authenticated;
DROP POLICY IF EXISTS "admin_insert_audit_log" ON public.audit_log;
CREATE POLICY "admin_insert_audit_log" ON public.audit_log FOR INSERT TO authenticated
WITH CHECK (public.current_user_role() = 'admin');
