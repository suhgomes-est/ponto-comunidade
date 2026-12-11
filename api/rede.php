
<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if($_SERVER['REQUEST_METHOD']==='OPTIONS'){
    http_response_code(204);
    exit;
}

require_once __DIR__.'/db.php';

function resposta($ok,$msg='',$extra=[],$status=200){
    http_response_code($status);
    echo json_encode(
        array_merge(['sucesso'=>$ok,'mensagem'=>$msg],$extra),
        JSON_UNESCAPED_UNICODE
    );
    exit;
}

function usuario(){
    $h = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if (!$h && function_exists('getallheaders')) {
        $headers = getallheaders();

        foreach ($headers as $chave => $valor) {
            if (strtolower($chave) === 'authorization') {
                $h = $valor;
                break;
            }
        }
    }

    if (!preg_match('/Bearer\s+(.+)/i', $h, $m)) {
        resposta(false, 'Entre novamente.', [], 401);
    }

    $ch = curl_init(
        'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' . FIREBASE_API_KEY
    );

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_POST => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode(['idToken' => trim($m[1])]),
        CURLOPT_TIMEOUT => 15
    ]);

    $ret = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    if ($ret === false || $code !== 200) {
        resposta(false, 'Autenticação inválida.', [], 401);
    }

    $u = json_decode($ret, true)['users'][0] ?? null;

    if (!$u) {
        resposta(false, 'Usuário não identificado.', [], 401);
    }

    return $u;
}

try{
    $u=usuario();

    $uid=$u['localId'];
    $nome=$u['displayName']??'Usuário';
    $foto=$u['photoUrl']??'';

    if($_SERVER['CONTENT_TYPE']??'' ){
        if(str_contains($_SERVER['CONTENT_TYPE'],'application/json')){
            $d=json_decode(file_get_contents('php://input'),true)??[];
        }else{
            $d=$_POST;
        }
    }else{
        $d=[];
    }

    $acao=$d['acao']??'';
    $pdo=conectarBanco();

    if($acao==='listar'){
        $sql="SELECT p.id,p.usuario_uid,p.nome_usuario,p.foto_usuario,p.titulo,p.legenda,p.imagem_url,p.criado_em,
        (SELECT COUNT(*) FROM comentarios c WHERE c.post_id=p.id) total_comentarios
        FROM publicacoes p ORDER BY p.criado_em DESC";

        resposta(true,'',['publicacoes'=>$pdo->query($sql)->fetchAll()]);
    }

    if($acao==='criar'){
        $titulo=trim($d['titulo']??'');
        $legenda=trim($d['legenda']??'');

        if($titulo===''){
            resposta(false,'Informe um título para a publicação.',[],400);
        }

        if(!isset($_FILES['imagem'])||$_FILES['imagem']['error']!==UPLOAD_ERR_OK){
            resposta(false,'Selecione uma imagem válida para enviar.',[],400);
        }

        $arquivo=$_FILES['imagem'];

        if($arquivo['size']>5*1024*1024){
            resposta(false,'A imagem deve ter no máximo 5 MB.',[],400);
        }

        $finfo=new finfo(FILEINFO_MIME_TYPE);
        $tipo=$finfo->file($arquivo['tmp_name']);

        $tipos=[
            'image/jpeg'=>'jpg',
            'image/png'=>'png',
            'image/webp'=>'webp',
            'image/gif'=>'gif'
        ];

        if(!isset($tipos[$tipo])){
            resposta(false,'Formato de imagem não permitido.',[],400);
        }

        $pasta=__DIR__.'/../uploads';

        if(!is_dir($pasta)){
            mkdir($pasta,0755,true);
        }

        $nomeArquivo=bin2hex(random_bytes(16)).'.'.$tipos[$tipo];
        $destino=$pasta.'/'.$nomeArquivo;

        if(!move_uploaded_file($arquivo['tmp_name'],$destino)){
            resposta(false,'Não foi possível salvar a imagem.',[],500);
        }

        $img='uploads/'.$nomeArquivo;

        $s=$pdo->prepare('INSERT INTO publicacoes(usuario_uid,nome_usuario,foto_usuario,titulo,legenda,imagem_url) VALUES(?,?,?,?,?,?)');

        $s->execute([$uid,$nome,$foto,$titulo,$legenda,$img]);

        resposta(true,'Publicação criada!');
    }

    if($acao==='comentarios'){
        $id=filter_var($d['post_id']??null,FILTER_VALIDATE_INT);

        if(!$id){
            resposta(false,'Publicação inválida.',[],400);
        }

        $s=$pdo->prepare('SELECT nome_usuario,foto_usuario,texto,criado_em FROM comentarios WHERE post_id=? ORDER BY criado_em');

        $s->execute([$id]);

        resposta(true,'',['comentarios'=>$s->fetchAll()]);
    }

    if($acao==='comentar'){
        $id=filter_var($d['post_id']??null,FILTER_VALIDATE_INT);
        $texto=trim($d['texto']??'');

        if(!$id||$texto===''||strlen($texto)>2400){
            resposta(false,'Comentário inválido.',[],400);
        }

        $s=$pdo->prepare('SELECT id FROM publicacoes WHERE id=?');
        $s->execute([$id]);

        if(!$s->fetch()){
            resposta(false,'Publicação não encontrada.',[],404);
        }

        $s=$pdo->prepare('INSERT INTO comentarios(post_id,usuario_uid,nome_usuario,foto_usuario,texto) VALUES(?,?,?,?,?)');

        $s->execute([$id,$uid,$nome,$foto,$texto]);

        resposta(true,'Comentário enviado!');
    }

    if($acao==='excluir'){
        $id=filter_var($d['id']??null,FILTER_VALIDATE_INT);

        if(!$id){
            resposta(false,'Publicação inválida.',[],400);
        }

        $s=$pdo->prepare('SELECT imagem_url FROM publicacoes WHERE id=? AND usuario_uid=?');
        $s->execute([$id,$uid]);

        $publicacao=$s->fetch();

        if(!$publicacao){
            resposta(false,'Publicação não encontrada ou não pertence a você.',[],404);
        }

        $s=$pdo->prepare('DELETE FROM publicacoes WHERE id=? AND usuario_uid=?');
        $s->execute([$id,$uid]);

        $arquivo=__DIR__.'/../'.$publicacao['imagem_url'];

        if(str_starts_with($publicacao['imagem_url'],'uploads/')&&is_file($arquivo)){
            unlink($arquivo);
        }

        resposta(true,'Publicação excluída!');
    }

    resposta(false,'Ação não reconhecida.',[],400);

}catch(Throwable $e){
    error_log($e->getMessage());
    resposta(false,'Erro no servidor. Confira as configurações.',[],500);
}
