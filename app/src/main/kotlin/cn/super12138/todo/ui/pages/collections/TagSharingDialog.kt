package cn.super12138.todo.ui.pages.collections

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import cn.super12138.todo.logic.database.taskTags
import cn.super12138.todo.logic.sync.SyncRepository
import cn.super12138.todo.ui.components.*
import androidx.compose.runtime.saveable.rememberSaveable
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun TagSharingDialog(tag: String?, repo: SyncRepository = org.koin.compose.koinInject(), onClose: () -> Unit, onChanged: () -> Unit = {}) {
    val status by repo.status.collectAsState()
    var connecting by remember { mutableStateOf(!status.state.authenticated) }
    LaunchedEffect(status.state.authenticated, status.busy) {
        if (!status.state.authenticated) connecting = true
        else if (!status.busy) connecting = false
    }
    if (!status.state.authenticated || connecting) {
        cn.super12138.todo.ui.pages.settings.SyncConnectionDialog(repo, close = onClose)
        return
    }
    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    var state by remember(tag) { mutableStateOf(JSONObject()) }
    var input by remember(tag) { mutableStateOf("") }
    var link by remember(tag) { mutableStateOf("") }
    var preview by remember(tag) { mutableStateOf<JSONObject?>(null) }
    var busy by remember(tag) { mutableStateOf(true) }
    var notice by remember { mutableIntStateOf(0) }
    var leaving by remember { mutableStateOf(false) }
    fun perform(block: suspend () -> Unit) {
        if (busy) return
        busy = true
        scope.launch {
            notice = 0
            try { block() }
            catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (e: Exception) {
                notice = when(e.message) {
                    "alreadyMember" -> R.string.already_member
                    "handleUnknown" -> R.string.handle_unknown
                    "sharingUnavailable" -> R.string.sharing_unavailable
                    else -> R.string.share_error
                }
            } finally { busy = false }
        }
    }
    suspend fun refresh() { state = repo.tagSharing("list"); onChanged() }
    LaunchedEffect(repo, tag) {
        try {
            state = repo.tagSharing("list")
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            notice = R.string.share_error
        } finally {
            busy = false
        }
    }
    var recipients by rememberSaveable(tag) { mutableStateOf(arrayListOf<String>()) }
    var editing by rememberSaveable(tag) { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    fun send() {
        confirm=false
        perform {
            for (p in recipients.toList()) {
                sendRecipient(repo, requireNotNull(tag), p)
                recipients=ArrayList(recipients-p)
            }
            refresh()
            notice=R.string.share_sent
        }
    }
    if(confirm) ConfirmNewRecipients(recipients,{confirm=false},::send)
    AlertDialog(onDismissRequest = onClose,
        title = { Text(if(tag==null) stringResource(R.string.share_invites) else stringResource(R.string.share_tag)+" · "+tag) },
        confirmButton = { TextButton(onClick=onClose) { Text(stringResource(R.string.action_close)) } },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement=Arrangement.spacedBy(8.dp)) {
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (tag != null) {
                    val members = state.optJSONObject("tagsByName")?.optJSONObject(tag)?.optJSONArray("members")
                    if (members != null) {
                        Text(stringResource(R.string.share_members))
                        for(i in 0 until members.length()) {
                            val p = members.getJSONObject(i)
                            Text("${p.getString("name")} (@${p.getString("handle")})")
                        }
                    }
                    RecipientPicker(repo,recipients,!busy,{recipients=ArrayList(it)},{editing=it})
                    TextButton(enabled=!busy && !editing && recipients.isNotEmpty(),onClick={
                        if(recipients.any { !JSONObject(it).optBoolean("known") }) confirm=true else send()
                    }) {Text(stringResource(R.string.share_invite))}
                    TextButton(enabled=!busy,onClick={perform {
                        val code=repo.tagSharing("invite",tag).getString("code")
                        val origin=repo.status.value.state.origin.trimEnd('/')
                        link="$origin/#invite=$code";refresh()
                    }}) {Text(stringResource(R.string.share_create_code))}
                    if(link.isNotEmpty()) {
                        OutlinedTextField(link,{},readOnly=true,label={Text(stringResource(R.string.share_link))})
                        TextButton(onClick={
                            context.getSystemService(android.content.ClipboardManager::class.java).setPrimaryClip(android.content.ClipData.newPlainText(context.getString(R.string.share_link),link))
                            notice=R.string.share_copied
                        }) {Text(stringResource(R.string.share_copy))}
                    }
                    if(members!=null) TextButton(enabled=!busy,onClick={
                        if(leaving) perform {repo.tagSharing("leave",tag);onChanged();onClose()} else leaving=true
                    }) {Text(stringResource(if(leaving) R.string.share_confirm_leave else R.string.share_leave))}
                } else {
                    OutlinedTextField(input,{input=it;preview=null},singleLine=true,label={Text(stringResource(R.string.share_code))})
                    val code=input.trim().substringAfterLast("#invite=")
                    TextButton(enabled=!busy && code.isNotBlank(),onClick={perform {preview=repo.tagSharing("preview",arguments=mapOf("code" to code))}}) {Text(stringResource(R.string.share_preview))}
                    val incoming=state.optJSONArray("invitations")
                    val invites=preview?.let { listOf(it) } ?: List(incoming?.length() ?: 0) {incoming!!.getJSONObject(it)}
                    for(invite in invites) {
                        val inviter=invite.getJSONObject("inviter")
                        Text("${invite.getString("name")} · ${inviter.getString("name")} (@${inviter.getString("handle")})")
                        TextButton(enabled=!busy,onClick={perform {
                            val args=if(preview!=null) mapOf("code" to code) else mapOf("invitation" to invite.getString("id"))
                            repo.tagSharing("accept",arguments=args);preview=null;input="";refresh();notice=R.string.share_accepted
                        }}) {Text(stringResource(R.string.share_accept))}
                    }
                }
                if(notice!=0) Text(stringResource(notice))
            }
        })
}

@Composable
internal fun TaskRemovalDialog(tasks: List<cn.super12138.todo.logic.database.TaskEntity>, tagScope: String?,
    onPrivate: (Set<Int>) -> Unit, onDone: () -> Unit, onDismiss: () -> Unit,
    repo: SyncRepository = org.koin.compose.koinInject()) {
    val items = remember { tasks.toList() }
    val scope = rememberCoroutineScope()
    var names by remember { mutableStateOf<Set<String>?>(null) }
    var error by remember { mutableStateOf(false) }
    var retry by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var index by remember { mutableIntStateOf(0) }
    LaunchedEffect(retry) {
        names = if (!repo.status.value.state.authenticated) emptySet() else
            runCatching { repo.tagSharing("list").getJSONObject("tagsByName").keys().asSequence().toSet() }
                .getOrElse { repo.cachedSharedTags() }
    }
    val shared = items.filter { task -> task.taskTags.any { it in names.orEmpty() } }
    val current = shared.getOrNull(index)
    val choices = current?.taskTags.orEmpty().filter { it in names.orEmpty() }
    val personal = items.filter { it !in shared }.map { it.id }.toSet()
    AlertDialog(onDismissRequest=onDismiss, title={Text(stringResource(if(current==null) R.string.action_delete else R.string.share_choose))},
        text={Column {
            if(error) Text(stringResource(R.string.share_error))
            if(names==null && !error) CircularProgressIndicator()
            if(current!=null) {
                Text(current.content)
                for(tag in choices.filter { tagScope !in choices || it==tagScope }) {
                    TextButton(enabled=!busy,onClick={
                        busy=true;scope.launch {
                            try {
                                repo.tagSharing("remove",tag,mapOf("task" to current.syncId))
                                index++
                                if(index==shared.size && personal.isEmpty()) onDone()
                            } catch(e:kotlinx.coroutines.CancellationException){throw e}
                              catch(e:Exception){error=true}
                            finally {busy=false}
                        }
                    }) {Text(stringResource(R.string.share_remove,tag))}
                }
            } else if(names!=null) Text(stringResource(R.string.tip_delete_task,personal.size))
        }},
        confirmButton={
            if(names==null && error) TextButton(onClick={error=false;retry++}){Text(stringResource(R.string.overview_retry))}
            if(names!=null && current==null) TextButton(onClick={if(personal.isNotEmpty()) onPrivate(personal);onDone()}){Text(stringResource(R.string.action_delete))}
        },dismissButton={TextButton(onClick=onDismiss){Text(stringResource(R.string.action_cancel))}})
}
