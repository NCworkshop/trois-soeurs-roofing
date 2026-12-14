export const fr = {
  meta: {
    title: "Trois Sœurs Compagnons",
    description:
      "Tableau de bord de toiture de Trois Sœurs Compagnons, au Québec.",
  },
  landing: {
    brand: "Trois Sœurs Compagnons",
    kicker: "Couvreurs",
    title: "Tableau de bord de toiture",
    body: "Les dossiers de chantier, les clients et les soumissions seront suivis ici.",
    trade: "Réparation, remplacement et inspection.",
    region: "Québec",
  },
  notFound: {
    title: "Page introuvable",
    body: "Cette adresse ne correspond à aucune page.",
    home: "Retour à l'accueil",
  },
  error: {
    title: "Une erreur est survenue",
    body: "Le tableau de bord n'a pas pu s'afficher.",
    retry: "Réessayer",
  },
  nav: {
    dashboard: "Tableau de bord",
    jobs: "Chantiers",
    clients: "Clients",
    quotes: "Soumissions",
    settings: "Réglages",
  },
  shell: {
    openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu",
    logout: "Se déconnecter",
  },
  dashboard: {
    title: "Tableau de bord",
    hello: "Bonjour, {name}",
    summary: "Chantiers",
    recent: "Chantiers récents",
    empty: "Aucun chantier pour le moment.",
  },
  status: {
    DRAFT: "Brouillon",
    SUBMITTED: "Soumise",
    SENT: "Envoyée",
    WON: "Gagnée",
    LOST: "Perdue",
  },
  priority: {
    LOW: "Basse",
    NORMAL: "Normale",
    HIGH: "Haute",
    URGENT: "Urgente",
  },
  jobType: {
    ROOF_REPAIR: "Réparation",
    REPLACEMENT: "Remplacement",
    INSPECTION: "Inspection",
  },
  login: {
    title: "Connexion",
    intro: "Espace réservé au couvreur.",
    username: "Nom d'utilisateur",
    password: "Mot de passe",
    submit: "Se connecter",
    pending: "Connexion…",
    invalid: "Nom d'utilisateur ou mot de passe incorrect.",
    limited: "Trop de tentatives. Réessayez dans un moment.",
    misconfigured: "La connexion n'est pas configurée. SESSION_SECRET est requis.",
  },
} as const;
