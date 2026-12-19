package cn.super12138.todo.ui.pages.editor.components

import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.*
import androidx.compose.runtime.*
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
    enabled: Boolean, move: (String, Int) -> Unit, content: @Composable () -> Unit
) {
    val current by rememberUpdatedState(steps)
    var finger by remember { mutableStateOf<Float?>(null) }
    val active = finger != null
    val label = item.content.ifBlank { stringResource(R.string.task_subtask_label, index + 1) }
    val grip = stringResource(R.string.task_step_drag, label)
    val up = stringResource(R.string.overview_move_up, label)
    val down = stringResource(R.string.overview_move_down, label)

    val edge = with(androidx.compose.ui.platform.LocalDensity.current) { 48.dp.toPx() }
    // Track the finger in viewport coordinates, independent of row height and scrolling.
    LaunchedEffect(active) {
        while (active && isActive) {
            withFrameNanos { }
            val y = finger ?: break
            val layout = list.layoutInfo
            val row = layout.visibleItemsInfo.find { it.key == item.id } ?: break
            val direction = when {
                y < row.offset -> -1
                y > row.offset + row.size -> 1
                else -> 0
            }
            val from = current.indexOfFirst { it.id == item.id }
            val adjacent = current.getOrNull(from + direction)
            val neighbor = layout.visibleItemsInfo.find { it.index == row.index + direction }
            if (direction != 0 && adjacent != null && neighbor != null && neighbor.key == adjacent.id &&
                (y - (neighbor.offset + neighbor.size / 2)) * direction >= 0) {
                move(item.id, from + direction)
                continue
            }
            val speed = when {
                y < layout.viewportStartOffset + edge && from > 0 -> -edge / 8
                y > layout.viewportEndOffset - edge && from < current.lastIndex -> edge / 8
                else -> 0f
            }
            if (speed != 0f) list.scrollBy(speed)
        }
    }
    Surface(color = if (active) MaterialTheme.colorScheme.secondaryContainer else androidx.compose.ui.graphics.Color.Transparent,
        shape = MaterialTheme.shapes.small) {
        Row(Modifier.fillMaxWidth()) {
            Box(Modifier.size(48.dp, 56.dp).semantics {
                contentDescription = grip
                customActions = buildList {
                    if (enabled && index > 0) add(CustomAccessibilityAction(up) { move(item.id, index - 1); true })
                    if (enabled && index < steps.lastIndex) add(CustomAccessibilityAction(down) { move(item.id, index + 1); true })
                }
            }.pointerInput(item.id, enabled) {
                if (enabled) detectDragGestures(
                    onDragStart = { start ->
                        finger = list.layoutInfo.visibleItemsInfo.find { it.key == item.id }?.let { it.offset + start.y }
                    },
                    onDragEnd = { finger = null }, onDragCancel = { finger = null }
                ) { change, delta ->
                    change.consume()
                    finger = finger?.plus(delta.y)
                }
            }, contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.ic_overview_drag), null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Box(Modifier.weight(1f)) { content() }
        }
    }
}
