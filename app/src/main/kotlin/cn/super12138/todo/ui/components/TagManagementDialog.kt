package cn.super12138.todo.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cn.super12138.todo.R
import cn.super12138.todo.logic.nextTagColor
import cn.super12138.todo.ui.pages.settings.SettingsDataCategoryViewModel
import cn.super12138.todo.logic.sync.SyncRepository
import kotlinx.coroutines.launch
import org.json.JSONObject
import org.koin.compose.viewmodel.koinViewModel

/** Empty tag opens creation; a non-empty tag edits the shared identity. */
@Composable
fun TagManagementDialog(
    tag: String,
    onDismiss: () -> Unit,
    initialColor: Int? = null,
    viewModel: SettingsDataCategoryViewModel = koinViewModel(),
    onSaved: (String) -> Unit = {}
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val hiddenTags by viewModel.agendaHiddenTags.collectAsStateWithLifecycle(emptySet())
    var name by rememberSaveable(tag) { mutableStateOf(tag) }
    var colorHex by rememberSaveable(tag) { mutableStateOf<String?>(null) }
    var chosenIcon by rememberSaveable(tag) { mutableStateOf<String?>(null) }
    var agendaVisibilityDraft by rememberSaveable(tag) { mutableStateOf<Boolean?>(null) }
    val hiddenFromAgenda = agendaVisibilityDraft ?: (tag in hiddenTags)
    val icon = chosenIcon ?: state.tagIcons[tag] ?: "tag"
    var confirmDelete by rememberSaveable(tag) { mutableStateOf(false) }
    LaunchedEffect(tag) { viewModel.clearError() }
    val color = colorHex ?: tagColorHex(initialColor ?: state.tagColors[tag]
        ?: nextTagColor(state.tagColors.values.toSet()))
    val targetName = if (name == tag) name else name.trim()
    val duplicate = targetName != tag && state.categories.any {
        it != tag && it.trim().equals(targetName, ignoreCase = true)
    }
    val repo: SyncRepository = org.koin.compose.koinInject()
    val syncState by repo.status.collectAsState()
    val scope = rememberCoroutineScope()
    var recipients by rememberSaveable(tag) { mutableStateOf(arrayListOf<String>()) }
    var editing by rememberSaveable(tag) { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var saved by rememberSaveable(tag) { mutableStateOf(false) }
    var connect by rememberSaveable { mutableStateOf(false) }
    val busy = state.isSaving || sending
    val dismiss = { if (!busy) onDismiss() }
    val properties = DialogProperties(dismissOnBackPress = !busy, dismissOnClickOutside = !busy)
    val valid = !busy && !editing && targetName.isNotBlank() && (saved || !duplicate) && parseTagColor(color) != null
    fun invite() {
        sending = true
        failed = false
        scope.launch {
            try {
                for (person in recipients.toList()) {
                    sendRecipient(repo, targetName, person)
                    recipients = ArrayList(recipients - person)
                }
                onDismiss()
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (_: Exception) { failed = true }
            finally { sending = false }
        }
    }
    fun save() {
        confirm = false
        if (saved) invite()
        else viewModel.saveTag(tag.takeIf { it.isNotEmpty() }, name, parseTagColor(color)!!, icon, agendaVisibilityDraft) {
            saved = true
            onSaved(targetName)
            if (recipients.isEmpty()) onDismiss() else invite()
        }
    }
    if (confirm) ConfirmNewRecipients(recipients, {confirm = false}, ::save)
    if (connect && !syncState.state.authenticated) {
        cn.super12138.todo.ui.pages.settings.SyncConnectionDialog(repo, close = {connect=false})
        return
    }

    if (confirmDelete) {
        TagDeleteDialog(tag, onDismiss = { confirmDelete = false }, onDeleted = onDismiss,
            viewModel = viewModel)
        return
    }

    AlertDialog(
        onDismissRequest = dismiss,
        title = { Text(stringResource(if (tag.isEmpty()) R.string.tag_create else R.string.tag_edit)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (tag.isNotEmpty()) {
                    Row(
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(
                            value = hiddenFromAgenda,
                            enabled = !busy && !saved,
                            role = Role.Switch,
                            onValueChange = { agendaVisibilityDraft = it }
                        ),
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            painterResource(R.drawable.ic_visibility_off),
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Column(Modifier.weight(1f)) {
                            Text(stringResource(R.string.tag_hide_from_agenda))
                            Text(stringResource(R.string.tag_hide_from_agenda_hint),
                                style = MaterialTheme.typography.bodySmall)
                        }
                        Switch(checked = hiddenFromAgenda, onCheckedChange = null, enabled = !busy && !saved)
                    }
                    Text(stringResource(R.string.tag_edit_scope), style = MaterialTheme.typography.bodyMedium)
                }
                OutlinedTextField(
                    value = name, onValueChange = { name = it; viewModel.clearError() },
                    label = { Text(stringResource(R.string.tag_name)) },
                    singleLine = true, enabled = !busy && !saved, isError = duplicate,
                    supportingText = if (duplicate) ({ Text(stringResource(R.string.tag_name_exists)) }) else null,
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth()
                )
                CategoryIconPicker(icon, !busy && !saved) { chosenIcon = it }
                TagColorPicker(color, onChange = { colorHex = it; viewModel.clearError() }, enabled = !busy && !saved)
                if (syncState.state.authenticated) {
                    RecipientPicker(repo, recipients, !busy, { recipients = ArrayList(it) }, { editing = it })
                } else TextButton(onClick = {connect=true}) { Text(stringResource(R.string.share_sign_in)) }
                if (failed) Text(stringResource(R.string.share_retry), color = MaterialTheme.colorScheme.error)
                state.error?.let { Text(stringResource(it), color = MaterialTheme.colorScheme.error) }
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
                if (tag.isNotEmpty()) {
                    HorizontalDivider()
                    TextButton(onClick = { confirmDelete = true; viewModel.clearError() }, enabled = !busy && !saved,
                        colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) {
                        Icon(painterResource(R.drawable.ic_delete), null, Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(stringResource(R.string.tag_delete))
                    }
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = { if (recipients.any { !JSONObject(it).optBoolean("known") }) confirm = true else save() }, enabled = valid
            ) { Text(stringResource(R.string.action_save)) }
        },
        dismissButton = {
            TextButton(onClick = dismiss, enabled = !busy) { Text(stringResource(R.string.action_cancel)) }
        },
        properties = properties
    )
}

@Composable
fun TagDeleteDialog(
    tag: String,
    onDismiss: () -> Unit,
    onDeleted: () -> Unit = onDismiss,
    viewModel: SettingsDataCategoryViewModel = koinViewModel()
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    LaunchedEffect(tag) { viewModel.clearError() }
    val count = state.usageCounts[tag] ?: 0
    val dismiss = { if (!state.isSaving) { viewModel.clearError(); onDismiss() } }
    AlertDialog(
        onDismissRequest = dismiss,
        icon = { Icon(painterResource(R.drawable.ic_delete), null) },
        title = { Text(stringResource(R.string.tag_delete_title, tag)) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(if (count == 0) stringResource(R.string.tag_delete_unused)
                    else pluralStringResource(R.plurals.tag_delete_message, count, count))
                state.error?.let { Text(stringResource(it), color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { viewModel.deleteTag(tag, onDeleted) }, enabled = !state.isSaving,
                colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) {
                Text(stringResource(R.string.tag_delete))
            }
        },
        dismissButton = {
            TextButton(onClick = dismiss, enabled = !state.isSaving) {
                Text(stringResource(R.string.action_cancel))
            }
        },
        properties = DialogProperties(dismissOnBackPress = !state.isSaving, dismissOnClickOutside = !state.isSaving)
    )
}
