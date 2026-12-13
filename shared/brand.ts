/**
 * Centralized Brand Identity Configuration — Le Témoin
 * Change values here to rebrand the entire publication consistently.
 */
export const BRAND = {
  name: "Le Témoin",
  shortMark: "LT",
  motto: "Presse Indépendante · Every Angle, Verified",
  shortMotto: "Every Angle, Verified",
  editionLabel: "Édition Internationale",
  description:
    "Independent global press delivering bias-transparent, source-verified journalism with full ownership dossiers and accountable newsroom review.",
  domain: "letemoin.press",
  copyrightHolder: "Le Témoin Press",
  foundedYear: 2026,
  demoAccounts: {
    admin: {
      email: "admin@letemoin.press",
      password: "admin123",
      roleLabel: "Managing Editor",
      name: "Henri Laurent",
    },
    editor: {
      email: "claire@letemoin.press",
      password: "editor123",
      roleLabel: "Senior Journalist",
      name: "Claire Moreau",
    },
    reader: {
      email: "reader@letemoin.press",
      password: "reader123",
      roleLabel: "Subscriber",
      name: "Lucas Delacroix",
    },
  },
} as const;
