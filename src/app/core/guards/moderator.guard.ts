import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SuggestionsService } from '../services/suggestions.service';
import { SupabaseService } from '../services/supabase.service';

/** Moderators only. The database decides (`is_moderator()`), so a suspended one is turned away too. */
export const moderatorGuard: CanActivateFn = async (_route, state) => {
  const supabase = inject(SupabaseService);
  const suggestions = inject(SuggestionsService);
  const router = inject(Router);
  await supabase.ready;
  if (!supabase.session()) {
    return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
  }
  return (await suggestions.isModerator()) ? true : router.parseUrl('/');
};
