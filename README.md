# EscolaAtiva - Aplicação Web de Gestão de Atividades Escolares

Aplicação Web desenvolvida no âmbito da disciplina de **Construção de Páginas Web (CPW)** do 12.º ano. Permite registar, consultar, filtrar, editar e gerir atividades escolares (como workshops, visitas de estudo e eventos), garantindo a persistência de dados no navegador.

## 👥 Grupo
* **Elemento A:** Afonso Basto
* **Elemento B:** Alina Ji

---

## 🚀 Requisitos da Aplicação
* **R1:** Interface responsiva adaptada a computadores e telemóveis (com Bootstrap).
* **R2:** Componentes reutilizáveis (`AtividadeForm`, `AtividadeCard`, `FiltrosBar`).
* **R3:** Gestão completa de atividades (Adicionar, Listar, Editar e Eliminar).
* **R4:** Pesquisa em tempo real por título e filtros por estado (Pendentes / Concluídas).
* **R5:** Validação de formulários (impede o registo de campos obrigatórios vazios).
* **R6:** Interatividade dinâmica sem recarregar a página (Vue.js 3).
* **R7:** Persistência de dados utilizando o `localStorage`.
* **R8:** Separação coerente de componentes, lógica e estilos.

---

## 💻 Tecnologias Utilizadas
* **Vue.js 3** (com Vite)
* **Bootstrap 5** (para a estilização responsiva)
* **JavaScript (ES6+)**
* **HTML5 e CSS3**

---

## ⚙️ Instruções de Instalação e Execução

Para executares o projeto localmente no teu computador, segue os passos abaixo:

1. **Pré-requisitos:** Certifica-te de que tens o [Node.js](https://nodejs.org/) instalado no teu computador.

2. **Clonar ou descarregar o projeto:**
   Extrai a pasta do projeto ou abre o terminal no diretório raiz da aplicação.

3. **Instalar as dependências:**
   Executa o seguinte comando no terminal:
   ```bash
   npm install

---

## 🗄️ Base de dados MySQL e perfis

Os dados (utilizadores e atividades) ficam numa base de dados **MySQL** chamada `escola_ativa`, criada automaticamente na primeira execução. Pode ver-se no phpMyAdmin (XAMPP).

### Perfis
| Perfil | Pode |
|---|---|
| **Aluno** | Ver e pesquisar atividades (só leitura). Quem se regista fica sempre como aluno. |
| **Professor** | Ver, criar, editar e alterar o estado. **Pede** a eliminação (só desaparece se o admin confirmar). |
| **Admin** | Tudo o que o professor faz, **confirma ou rejeita** pedidos de eliminação, elimina atividades e altera o papel dos utilizadores. |

### Como executar
1. Instalar o **Node.js 18 ou superior** e o **XAMPP**.
2. Abrir o XAMPP e carregar em **Start** no **MySQL** (e no Apache, se quiser o phpMyAdmin).
3. Na pasta do projeto: `npm install`
4. `npm run build` (só na primeira vez, ou depois de alterar ficheiros `.vue`)
5. `npm run server`
6. Abrir **http://127.0.0.1:3000**

Por omissão liga-se com o utilizador `root` sem palavra-passe (XAMPP). Para mudar: variáveis `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME`.

### Novidades
- **Registo com pedido de tipo:** quem cria conta escolhe *Aluno* ou *Professor*. A conta fica **pendente** e só entra depois de o **admin aprovar** (ou rejeitar) em *Utilizadores → Pedidos de conta*. O tipo pedido só é aplicado na aprovação.
- **Calendário:** botão *Calendário* ao lado de *Lista*. Mostra todas as atividades por dia (respeita a pesquisa e os filtros); ao clicar num dia aparecem as atividades desse dia.
- **Controlo de autoria:** cada atividade guarda quem a criou e quando (`autor_id`, `criada_em`) e quem a alterou por último (`editada_por`, `editada_em`).

Se já tinhas a base de dados `escola_ativa`, as colunas novas são acrescentadas automaticamente ao arrancar o servidor; as contas existentes ficam ativas.

### Contas de exemplo
- admin@escola.pt / admin123
- professor@escola.pt / prof123
- aluno@escola.pt / aluno123

### Estrutura
- `server/index.js` – API REST, ligação ao MySQL, autenticação (JWT) e permissões.
- `src/api.js` – chamadas à API.
- `src/components/AdminView.vue` – gestão de papéis (só admin).
