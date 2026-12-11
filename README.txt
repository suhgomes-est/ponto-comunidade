PONTO — REDE DE FOTOS E COMENTÁRIOS

FUNCIONALIDADES
Login Google com Firebase Authentication; publicação de fotos com título e legenda; feed público; comentários; pesquisa; exclusão das próprias publicações.
Firebase Storage guarda as imagens. MySQL guarda publicações e comentários. PHP/PDO acessa o MySQL. JavaScript usa fetch/AJAX.

FIREBASE
1. Crie um projeto em https://console.firebase.google.com/ e adicione um aplicativo Web.
2. Em Authentication > Sign-in method, ative Google.
3. Em Authentication > Settings > Authorized domains, adicione o domínio do site.
4. Copie apiKey, authDomain, projectId, storageBucket e appId para firebaseConfig em app.js.
5. Copie a mesma apiKey para api/config.php.
6. Abra Storage e clique em Começar.
7. Em Storage > Rules, configure:
rules_version = '2';
service firebase.storage {
 match /b/{bucket}/o {
  match /publicacoes/{userId}/{fileName} {
   allow read: if true;
   allow write: if request.auth != null && request.auth.uid == userId
     && request.resource.size < 5 * 1024 * 1024
     && request.resource.contentType.matches('image/.*');
  }
 }
}
Confira o nome do bucket em firebaseConfig. Em projetos recentes pode terminar em .firebasestorage.app.

MYSQL E HOSPEDAGEM
1. Crie um banco MySQL na hospedagem.
2. No phpMyAdmin, selecione o banco e execute database.sql.
3. Preencha api/config.php com host, nome, usuário, senha e apiKey.
4. Envie index.html, style.css, app.js e a pasta api para a pasta pública do site.
5. Use HTTPS. O servidor precisa ter PHP, PDO MySQL e cURL.

TESTE
Entre com Google, publique uma foto, abra os comentários, envie um comentário, pesquise e teste com outra conta. Atualize a página para confirmar que os dados continuam salvos.

O PHP valida o token do Firebase antes de acessar o MySQL. O Firebase autentica e armazena fotos; o MySQL armazena textos e relações entre publicações e comentários.
