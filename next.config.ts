import type { NextConfig } from "next";

// Headers de segurança aplicados a toda resposta. HSTS é aplicado
// automaticamente pela Vercel em domínios HTTPS, mas declarar aqui não tem
// custo e ajuda em outros ambientes de deploy.
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  // pdfkit carrega arquivos de fonte (.afm) do disco em runtime via um
  // caminho relativo dentro do próprio pacote. O Turbopack tenta empacotar
  // essa leitura dinâmica e reescreve o caminho para um endereço virtual
  // que não existe de verdade, quebrando a geração de PDF SÓ no build de
  // produção (não em testes/dev). Marcar como pacote externo faz o Next
  // não empacotar o pdfkit — ele continua sendo resolvido via `require`
  // normal do Node contra o node_modules real. Descoberto via smoke test
  // manual contra o build real (`npm run start`), não em testes unitários.
  serverExternalPackages: ["pdfkit"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
