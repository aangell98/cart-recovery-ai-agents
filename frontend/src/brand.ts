// =============================================================================
// Marca — fuente única de verdad para el demo de Recuperación de Carritos.
// =============================================================================
// Reemplaza estos valores por los de tu marca. Es la fuente única de verdad para
// el nombre, el logo, la tagline y el color primario que se muestran en la app.
export function publicAsset(path: string, base = import.meta.env?.BASE_URL ?? '/'): string {
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}

export const BRAND = {
  bank: 'Acme',
  unit: 'Acme',
  product: 'Recuperación Inteligente',
  productAccent: 'de Carritos',
  logoUrl: publicAsset('brand-logo.svg'),
  logoAlt: 'Acme',
  microsoftLogo: publicAsset('microsoft.svg'),
  tagline: 'El agente que rescata cada cotización abandonada',
  primaryHex: '#4F46E5',
  caseId: 'CR-01',
  caseTitle: 'Recuperación de carritos abandonados',
} as const;

export interface TechBadge { logo: string; name: string; role: string; }

export const MS_STACK: TechBadge[] = [
  { logo: publicAsset('logos/functions.svg'),      name: 'Azure Functions + Event Grid', role: 'Detección en tiempo real del abandono mediante eventos del journey' },
  { logo: publicAsset('logos/foundry.svg'),        name: 'Azure AI Foundry',             role: 'Microsoft Agent Framework orquesta el agente de recuperación' },
  { logo: publicAsset('logos/azure-openai.svg'),   name: 'Azure OpenAI',                 role: 'Diagnostica el motivo del abandono y redacta el mensaje personalizado' },
  { logo: publicAsset('logos/communication.svg'),  name: 'Communication Services',       role: 'Entrega multicanal: WhatsApp, email, SMS y push' },
  { logo: publicAsset('logos/cosmos-db.svg'),      name: 'Azure Cosmos DB',              role: 'Estado del carrito, journey del cliente y trazas de recuperación' },
  { logo: publicAsset('logos/power-bi.svg'),       name: 'Power BI / Fabric',            role: 'Funnel de recuperación, prima rescatada y rendimiento por canal' },
  { logo: publicAsset('logos/entra.svg'),          name: 'Microsoft Entra ID',           role: 'Identidad, consentimiento y gobierno de acceso a datos' },
  { logo: publicAsset('logos/api-management.svg'), name: 'Azure API Management',          role: 'AI Gateway: políticas, límites de tokens y auditoría de cada mensaje' },
];

export type Tone = 'red' | 'emerald' | 'amber' | 'blue' | 'violet' | 'slate';
