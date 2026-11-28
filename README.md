# EscolaAtiva - Aplicação Web de Gestão de Atividades Escolares

Aplicação Web desenvolvida no âmbito da disciplina de **Construção de Páginas Web (CPW)** do 12.º ano. Permite registar, consultar, filtrar, editar e gerir atividades escolares (como workshops, visitas de estudo e eventos), com **base de dados MySQL**, **três perfis de utilizador** (aluno, professor e administrador) e uma vista de **calendário**.

## 👥 Grupo
* **Elemento A:** Afonso Basto
* **Elemento B:** Alina Ji

---

## 🚀 Requisitos da Aplicação
* **R1:** Interface responsiva adaptada a computadores e telemóveis (com Bootstrap).
* **R2:** Componentes reutilizáveis (`AtividadeForm`, `AtividadeCard`, `FiltrosBar`, `CalendarioView`, `AdminView`, entre outros).
* **R3:** Gestão completa de atividades (Adicionar, Listar, Editar e Eliminar).
* **R4:** Pesquisa em tempo real por título e filtros por estado (Pendentes / Concluídas).
* **R5:** Validação de formulários (impede o registo de campos obrigatórios vazios), no navegador e no servidor.
* **R6:** Interatividade dinâmica sem recarregar a página (Vue.js 3).
* **R7:** Persistência de dados numa base de dados **MySQL**.
* **R8:** Separação coerente de componentes, lógica e estilos.

---

## ✨ Funcionalidades

### Perfis de utilizador
| Perfil | O que pode fazer |
|---|---|
| **Aluno** | Ver e pesquisar atividades, em lista ou no calendário (só leitura). |
| **Professor** | Ver, criar, editar e alterar o estado das atividades. Não elimina diretamente: **pede a eliminação** ao administrador. |
| **Administrador** | Tudo o que o professor faz, mais: **aprovar ou rejeitar contas**, **confirmar ou rejeitar pedidos de eliminação**, eliminar atividades e alterar o papel dos utilizadores. |

As permissões são verificadas no **servidor** em cada pedido; esconder um botão na interface não chega para contornar as regras.

### Registo com aprovação do administrador
* Quem cria conta escolhe o tipo de utilizador pretendido (**Aluno** ou **Professor**).
* A conta fica **pendente** e não consegue entrar até o administrador decidir.
* O administrador vê um aviso e um contador no botão **Utilizadores** e aprova ou rejeita cada pedido. O tipo pedido só é aplicado na aprovação.
* Nenhum utilizador se pode registar como administrador.

### Eliminação com confirmação
* O professor carrega no caixote do lixo e a atividade fica marcada como **"Eliminação pedida"** (continua na base de dados).
* O administrador **confirma** (a atividade é eliminada) ou **rejeita** (o pedido é cancelado). O filtro *Pedidos de eliminação* ajuda a encontrá-los.

### Calendário
* Botão **Calendário** ao lado de **Lista**: mostra todas as atividades por dia, com navegação entre meses e botão *Hoje*.
* A pesquisa e os filtros também se aplicam ao calendário.
* Ao clicar num dia aparecem as atividades desse dia, com as mesmas ações de cada perfil.

### Controlo de autoria
* Cada atividade guarda **quem a criou e quando** e **quem a alterou por último e quando**.
* Esta informação aparece em todos os cartões ("Criada por … em …").

### Outras
* Perfil com fotografia, nome, email e palavra-passe (guardada cifrada).
* Modo escuro / claro.

---

## 💻 Tecnologias Utilizadas
* **Vue.js 3** (com Vite)
* **Bootstrap 5** e **Bootstrap Icons** (estilização responsiva)
* **Node.js + Express** (API REST)
* **MySQL** (via XAMPP) com o pacote `mysql2`
* **bcryptjs** (palavras-passe cifradas) e **JSON Web Tokens** (sessão)
* **JavaScript (ES6+)**, **HTML5** e **CSS3**

---

## ⚙️ Instruções de Instalação e Execução

1. **Pré-requisitos**
   * [Node.js](https://nodejs.org/) (versão 18 ou superior).
   * [XAMPP](https://www.apachefriends.org/) com o módulo **MySQL**.

2. **Ligar o MySQL**
   Abre o *XAMPP Control Panel* e carrega em **Start** no **MySQL** (e no **Apache**, se quiseres ver a base de dados no phpMyAdmin).

3. **Instalar as dependências** (na pasta do projeto):
   ```bash
   npm install
   ```

4. **Compilar a aplicação** (só na primeira vez, ou depois de alterares ficheiros `.vue`):
   ```bash
   npm run build
   ```

5. **Arrancar o servidor:**
   ```bash
   npm run server
   ```
   Na primeira execução, o servidor cria sozinho a base de dados `escola_ativa`, as tabelas e as contas de exemplo.

6. **Abrir a aplicação** no navegador:
   ```
   http://127.0.0.1:3000
   ```

> **Modo de desenvolvimento (opcional):** com o servidor a correr, `npm run dev` abre a aplicação com recarregamento automático (endereço indicado pelo Vite). Se o navegador não conseguir falar com o servidor, usa o passo 6.

### Ligação ao MySQL
Por omissão, o servidor liga-se com o utilizador `root` sem palavra-passe (configuração normal do XAMPP). Para alterar, define estas variáveis de ambiente antes de arrancar o servidor:

| Variável | Valor por omissão |
|---|---|
| `DB_HOST` | `127.0.0.1` |
| `DB_PORT` | `3306` |
| `DB_USER` | `root` |
| `DB_PASSWORD` | *(vazio)* |
| `DB_NAME` | `escola_ativa` |

Se o MySQL não estiver ligado, o servidor avisa para o iniciar no XAMPP.

### Ver a base de dados
Com o Apache e o MySQL ligados, abre `http://localhost/phpmyadmin` e escolhe a base de dados **escola_ativa** (tabelas `utilizadores` e `atividades`).

### Contas de exemplo
Criadas na primeira execução:

| Perfil | Email | Palavra-passe |
|---|---|---|
| Administrador | admin@escola.pt | admin123 |
| Professor | professor@escola.pt | prof123 |
| Aluno | aluno@escola.pt | aluno123 |

> Altera a palavra-passe do administrador (menu do perfil) antes de usares a aplicação a sério.

---

## 🗄️ Base de dados

**`utilizadores`**
| Campo | Descrição |
|---|---|
| `id` | Identificador |
| `nome`, `email` | Dados da conta (email único) |
| `password_hash` | Palavra-passe cifrada (bcrypt) |
| `papel` | `aluno`, `professor` ou `admin` |
| `papel_pedido` | Tipo pedido no registo, até à aprovação |
| `estado_conta` | `pendente`, `ativa` ou `rejeitada` |
| `avatar` | Fotografia de perfil |

**`atividades`**
| Campo | Descrição |
|---|---|
| `id` | Identificador |
| `titulo`, `descricao`, `data`, `estado` | Dados da atividade (`pendente` ou `concluida`) |
| `autor_id` | Quem criou a atividade |
| `criada_em` | Data de criação |
| `editada_por`, `editada_em` | Quem alterou por último e quando |
| `eliminacao_pedida_por` | Professor que pediu a eliminação (vazio se não houver pedido) |

Se já existia uma base de dados `escola_ativa` de uma versão anterior, as colunas novas são acrescentadas automaticamente ao arrancar o servidor.

---

## 📁 Estrutura do Projeto
```
escola-ativa/
├── server/
│   └── index.js              # API REST, MySQL, autenticação e permissões
├── src/
│   ├── api.js                # Pedidos ao servidor
│   ├── App.vue               # Componente principal
│   └── components/
│       ├── AtividadeCard.vue # Cartão de uma atividade
│       ├── AtividadeForm.vue # Formulário de criar/editar
│       ├── FiltrosBar.vue    # Pesquisa e filtros
│       ├── CalendarioView.vue# Calendário mensal
│       ├── AdminView.vue     # Contas por aprovar e papéis (admin)
│       ├── LoginView.vue     # Entrar e criar conta
│       ├── NavbarUser.vue    # Barra superior
│       └── PerfilView.vue    # Perfil do utilizador
├── index.html
└── package.json
```
