export const HELP_TEXT = `Commandes disponibles :
  deploy   ouvre le wizard de déploiement (env, branche source, options, confirmation)
  db       ouvre le wizard base de données (dump / restore Postgres par env) [alias: database]
  deliver    produit l'archive de livraison client (snapshot prod-only) [arg optionnel: ref git]
  dist-check smoke-test du livrable : extrait + démarre en isolation + vérifie app & data
             (--full : tour complet datalake + reco + Salesforce en dry-run)
  audit-sf   audit des tâches Salesforce : liste des batchs → récap → détail filtrable
             [alias: sf-audit, sf-report]
  help     affiche cette aide
  exit     quitte le REPL (alias: quit, Ctrl+D)
`;

export function printHelp(): void {
  process.stdout.write(HELP_TEXT);
}
