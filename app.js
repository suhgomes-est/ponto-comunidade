
import {initializeApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,onAuthStateChanged,signOut} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAAwCe2HtseAP6uGcldgfRHV-evZHUDt4M",
  authDomain: "ponto-6cf3c.firebaseapp.com",
  projectId: "ponto-6cf3c",
  storageBucket: "ponto-6cf3c.firebasestorage.app",
  messagingSenderId: "365386266451",
  appId: "1:365386266451:web:cc8138216ebd2b31b593a6"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const provider = new GoogleAuthProvider();

const $ = id => document.getElementById(id);

let usuario = null;
let posts = [];

if ($("btnGoogle")) {
  $("btnGoogle").onclick = async () => {
    try {
      await signInWithPopup(auth, provider);
    } catch (e) {
      if ($("mensagemLogin")) {
        $("mensagemLogin").textContent = "Não foi possível entrar. Confira o Firebase.";
      }
      console.error(e);
    }
  };
}

if ($("btnSair")) {
  $("btnSair").onclick = () => signOut(auth);
}

onAuthStateChanged(auth, async u => {
  usuario = u;

  if ($("telaLogin")) $("telaLogin").hidden = !!u;
  if ($("conteudo")) $("conteudo").hidden = !u;
  if ($("usuarioTopo")) $("usuarioTopo").hidden = !u;

  if (u) {
    if ($("nomeUsuario")) {
      $("nomeUsuario").textContent = u.displayName || u.email;
    }

    if ($("fotoUsuario")) {
      $("fotoUsuario").src = u.photoURL || "";
    }

    if ($("fotoCriador")) {
      $("fotoCriador").src = u.photoURL || "";
    }

    if ($("feed")) await carregar();
  }
});

async function api(acao, dados = {}) {
  const token = await usuario.getIdToken();

  const r = await fetch("api/rede.php", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}`
    },
    body: JSON.stringify({acao, ...dados})
  });

  const j = await r.json();

  if (!r.ok || !j.sucesso) {
    throw Error(j.mensagem || "Erro na comunicação com o servidor.");
  }

  return j;
}

if ($("imagem")) {
  $("imagem").onchange = () => {
    $("nomeArquivo").textContent =
      $("imagem").files[0]?.name || "Nenhuma foto selecionada";
  };
}

if ($("formPost")) {
  $("formPost").onsubmit = async e => {
    e.preventDefault();

    const f = $("imagem").files[0];

    if (!f || !f.type.startsWith("image/")) {
      $("mensagemPost").textContent = "Escolha uma foto válida.";
      return;
    }

    if (f.size > 5 * 1024 * 1024) {
      $("mensagemPost").textContent = "A foto deve ter no máximo 5 MB.";
      return;
    }

    const b = e.target.querySelector("button");
    b.disabled = true;
    $("mensagemPost").textContent = "Enviando...";

    try {
      const token = await usuario.getIdToken();
      const dados = new FormData();

      dados.append("acao", "criar");
      dados.append("titulo", $("titulo").value.trim());
      dados.append("legenda", $("legenda").value.trim());
      dados.append("imagem", f);

      const resposta = await fetch("api/rede.php", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${token}`
        },
        body: dados
      });

      const resultado = await resposta.json();

      if (!resposta.ok || !resultado.sucesso) {
        throw new Error(resultado.mensagem || "Erro ao enviar publicação.");
      }

      $("mensagemPost").textContent = "Publicação enviada!";

      window.location.href = "index.html";

    } catch (err) {
      $("mensagemPost").textContent = err.message;
      console.error(err);
    } finally {
      b.disabled = false;
    }
  };
}

async function carregar() {
  try {
    posts = (await api("listar")).publicacoes;
    mostrar();
  } catch (e) {
    if ($("vazio")) {
      $("vazio").textContent = e.message;
      $("vazio").hidden = false;
    }
  }
}

function el(tag, cls, txt) {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (txt !== undefined) x.textContent = txt;
  return x;
}

function mostrar() {
  if (!$("feed")) return;

  const q = $("pesquisa")?.value.toLowerCase() || "";

  const lista = posts.filter(p =>
    (p.titulo + " " + p.legenda + " " + p.nome_usuario).toLowerCase().includes(q)
  );

  $("feed").innerHTML = "";
  $("vazio").hidden = lista.length > 0;

  for (const p of lista) {
    const post = el("article", "post");
    const top = el("div", "post-topo");
    const foto = el("img");

    foto.src = p.foto_usuario || "";

    const autor = el("div", "post-autor");

    autor.append(
      el("b", "", p.nome_usuario),
      el("small", "", new Date(p.criado_em.replace(" ", "T")).toLocaleString("pt-BR"))
    );

    top.append(foto, autor);

    if (p.usuario_uid === usuario.uid) {
      const x = el("button", "excluir", "Excluir");
      x.onclick = () => excluir(p.id);
      top.append(x);
    }

    const texto = el("div", "post-texto");

    texto.append(el("h3", "", p.titulo));

    if (p.legenda) {
      texto.append(el("p", "", p.legenda));
    }

    const img = el("img", "post-imagem");
    img.src = p.imagem_url;
    img.alt = p.titulo;
    img.loading = "lazy";

    const acoes = el("div", "post-acoes");
    const bt = el("button", "comentarios-btn", `▤　${p.total_comentarios} comentários`);
    const area = el("section", "comentarios");

    bt.onclick = async () => {
      area.classList.toggle("aberto");

      if (area.dataset.ok !== "1" && area.classList.contains("aberto")) {
        await comentarios(p.id, area);
      }
    };

    acoes.append(bt);
    post.append(top, texto, img, acoes, area);
    $("feed").append(post);
  }
}

async function comentarios(id, area) {
  area.innerHTML = "";

  try {
    const dados = await api("comentarios", {post_id: id});

    dados.comentarios.forEach(c => {
      const linha = el("div", "comentario");
      const im = el("img");
      im.src = c.foto_usuario || "";

      const corpo = el("div");
      corpo.append(
        el("b", "", c.nome_usuario),
        el("p", "", c.texto)
      );

      linha.append(im, corpo);
      area.append(linha);
    });

    area.dataset.ok = "1";

    const form = el("form", "form-comentario");
    const input = el("input");
    const bt = el("button", "", "Enviar");

    input.placeholder = "Escreva um comentário...";
    input.maxLength = 600;
    input.required = true;
    bt.type = "submit";

    form.append(input, bt);

    form.onsubmit = async e => {
      e.preventDefault();
      bt.disabled = true;

      try {
        await api("comentar", {
          post_id: id,
          texto: input.value.trim()
        });

        await comentarios(id, area);
        await carregar();
        area.classList.add("aberto");

      } catch (err) {
        alert(err.message);
      } finally {
        bt.disabled = false;
      }
    };

    area.append(form);

  } catch (e) {
    area.textContent = e.message;
  }
}

async function excluir(id) {
  if (!confirm("Excluir esta publicação e seus comentários?")) return;

  try {
    await api("excluir", {id});
    await carregar();
  } catch (e) {
    alert(e.message);
  }
}

if ($("pesquisa")) {
  $("pesquisa").oninput = mostrar;
}
