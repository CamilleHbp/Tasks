package cn.super12138.todo.ui.pages.editor.components

import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInParent
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import cn.super12138.todo.logic.database.Subtask
import kotlinx.coroutines.isActive

@Composable
internal fun SortableStep(
    item: Subtask, steps: List<Subtask>, index: Int, list: LazyListState,
    enabled: Boolean, move: (String, Int) -> Unit,
    onAddImage: (studio.camille.vervetwodo.integration.TaskImage) -> Unit,
    onRemove: () -> Unit, content: @Composable () -> Unit
) {
    val current by rememberUpdatedState(steps)
    var finger by remember { mutableStateOf<Float?>(null) }
    var editing by remember { mutableStateOf(false) }
    var gripTop by remember { mutableFloatStateOf(0f) }
    val active = finger != null
    val label = item.content.ifBlank { stringResource(R.string.task_subtask_label, index + 1) }
    val grip = stringResource(R.string.task_step_drag, label)
    val up = stringResource(R.string.overview_move_up, label)
    val down = stringResource(R.string.overview_move_down, label)

    val edge = with(LocalDensity.current) { 48.dp.toPx() }
    val rowView = remember { BringIntoViewRequester() }
    val imeHeight = WindowInsets.ime.getBottom(LocalDensity.current)
    LaunchedEffect(editing, imeHeight) {
        if (editing) {
            withFrameNanos { }
            rowView.bringIntoView()
        }
    }

    // Also resolve the last pointer position when a quick drop falls between frames.
    fun moveAcrossNeighbor(y: Float): Boolean {
        val visible = list.layoutInfo.visibleItemsInfo
        val row = visible.find { it.key == item.id } ?: return false
        val direction = when {
            y < row.offset -> -1
            y > row.offset + row.size -> 1
            else -> return false
        }
        val from = current.indexOfFirst { it.id == item.id }
        val adjacent = current.getOrNull(from + direction) ?: return false
        if (adjacent.isCompleted != item.isCompleted) return false
        val neighbor = visible.find { it.index == row.index + direction } ?: return false
        if (neighbor.key != adjacent.id || (y - (neighbor.offset + neighbor.size / 2)) * direction < 0) return false
        move(item.id, from + direction)
        return true
    }

    LaunchedEffect(active) {
        while (active && isActive) {
            withFrameNanos { }
            val y = finger ?: break
            if (moveAcrossNeighbor(y)) continue
            val layout = list.layoutInfo
            val from = current.indexOfFirst { it.id == item.id }
            val speed = when {
                y < layout.viewportStartOffset + edge && from > 0 -> -edge / 8
                y > layout.viewportEndOffset - edge && from < current.lastIndex -> edge / 8
                else -> 0f
            }
            if (speed != 0f) list.scrollBy(speed)
        }
    }
    Column(Modifier.fillMaxWidth().bringIntoViewRequester(rowView).onFocusChanged { editing = it.hasFocus }.focusGroup()) {
        Surface(color = if (active) MaterialTheme.colorScheme.secondaryContainer else androidx.compose.ui.graphics.Color.Transparent,
            shape = MaterialTheme.shapes.small) {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(48.dp).onPlaced { gripTop = it.positionInParent().y }.pointerInput(item.id, enabled) {
                    if (enabled) detectDragGestures(
                        onDragStart = { start ->
                            finger = list.layoutInfo.visibleItemsInfo.find { it.key == item.id }?.let { it.offset + gripTop + start.y }
                        },
                        onDragEnd = { finger?.let { moveAcrossNeighbor(it) }; finger = null },
                        onDragCancel = { finger = null }
                    ) { change, delta ->
                        change.consume()
                        finger = finger?.plus(delta.y)
                    }
                }, contentAlignment = Alignment.Center) {
                    Icon(painterResource(R.drawable.ic_step_grip), grip,
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.testTag("step-grip-$index").semantics {
                            customActions = buildList {
                                if (enabled && steps.getOrNull(index - 1)?.isCompleted == item.isCompleted) add(CustomAccessibilityAction(up) { move(item.id, index - 1); true })
                                if (enabled && steps.getOrNull(index + 1)?.isCompleted == item.isCompleted) add(CustomAccessibilityAction(down) { move(item.id, index + 1); true })
                            }
                        })
                }
                Box(Modifier.weight(1f)) { content() }
            }
        }
        // Keep the result launcher alive while the system image picker owns focus.
        cn.super12138.todo.ui.components.TaskImages(emptyList(), item.id, label,
            onAdd = onAddImage, addAction = { loading, pick ->
                if (editing && !active) {
                    FlowRow(Modifier.fillMaxWidth().testTag("step-actions-$index"),
                        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                        TextButton(onClick = pick, enabled = enabled && !loading) {
                            Icon(painterResource(R.drawable.ic_step_image), null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(if (loading) R.string.task_image_loading else R.string.task_image_add))
                        }
                        val remove = stringResource(R.string.task_subtask_remove, index + 1)
                        TextButton(onClick = onRemove, enabled = enabled,
                            modifier = Modifier.semantics { contentDescription = remove },
                            colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) {
                            Icon(painterResource(R.drawable.ic_delete), null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(stringResource(R.string.step_remove_short))
                        }
                    }
                }
            })
    }
}
