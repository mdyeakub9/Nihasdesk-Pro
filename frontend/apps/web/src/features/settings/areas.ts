import {
  BookOpen,
  CircleDot,
  MessageSquare,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import type { Role } from '../session/types';

export type Section = {
  to: string;
  /** Key under `settings.` for the label and under `settings.intros.` for the line under the title. */
  key: string;
  icon: LucideIcon;
  roles?: Role[];
};

export type AreaKey = 'workspace' | 'profile';

type Group = {
  /** Key under `settings.groups.`. */
  key: string;
  sections: Section[];
};

export type Area = { key: AreaKey; groups: Group[] };

/**
 * Settings come in areas (Issue 183, design canvas "Settings · Workspace settings in groups"). The
 * chooser opens one area, and the menu shows only that area, in groups. `roles` only hides; the API
 * decides. Organization settings, the workspace's General page and Profile join once they have a
 * backend.
 */
export const areas: Area[] = [
  {
    key: 'workspace',
    groups: [
      { key: 'general', sections: [{ to: 'team', key: 'team', icon: Users }] },
      {
        key: 'inbox',
        sections: [
          { to: 'ai', key: 'ai', icon: Sparkles, roles: ['owner', 'admin'] },
          { to: 'knowledge', key: 'knowledge', icon: BookOpen },
          { to: 'saved-replies', key: 'savedReplies', icon: Zap },
          { to: 'tags', key: 'tags', icon: Tag },
          { to: 'statuses', key: 'statuses', icon: CircleDot },
        ],
      },
      {
        key: 'channels',
        sections: [{ to: 'channels', key: 'channels', icon: MessageSquare, roles: ['owner', 'admin'] }],
      },
    ],
  },
  {
    key: 'profile',
    groups: [
      { key: 'account', sections: [{ to: 'security', key: 'security', icon: Shield }] },
      { key: 'dashboard', sections: [{ to: 'preferences', key: 'preferences', icon: SlidersHorizontal }] },
    ],
  },
];

/** The area as this role sees it: hidden sections left out, and groups left empty dropped. */
export function visibleArea(area: Area, role: Role | undefined): Area {
  return {
    ...area,
    groups: area.groups
      .map((group) => ({
        ...group,
        sections: group.sections.filter(
          ({ roles }) => !roles || (role !== undefined && roles.includes(role)),
        ),
      }))
      .filter((group) => group.sections.length > 0),
  };
}

/** The area and group a settings section (its path segment) belongs to. */
export function findSection(to: string | undefined) {
  for (const area of areas) {
    for (const group of area.groups) {
      const section = group.sections.find((s) => s.to === to);
      if (section) return { area: area.key, group: group.key, section };
    }
  }
  return undefined;
}

const byKey = Object.fromEntries(areas.map((area) => [area.key, area])) as Record<AreaKey, Area>;

/** One area as this role sees it. */
export function areaFor(key: AreaKey, role: Role | undefined): Area {
  return visibleArea(byKey[key], role);
}
