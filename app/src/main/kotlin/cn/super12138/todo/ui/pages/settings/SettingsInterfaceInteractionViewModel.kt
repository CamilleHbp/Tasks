package cn.super12138.todo.ui.pages.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cn.super12138.todo.logic.SettingsRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

class SettingsInterfaceInteractionViewModel(
    private val settingsRepository: SettingsRepository
) : ViewModel() {
    val localUiState = MutableStateFlow(SettingsInterfaceUiState())
    val schedulingPreferences = settingsRepository.schedulingPreferencesFlow.stateIn(
        viewModelScope, SharingStarted.WhileSubscribed(5000), cn.super12138.todo.logic.SchedulingPreferences())
    fun setTimePickerDial(value: Boolean) { viewModelScope.launch { settingsRepository.setTimePickerDial(value) } }
    fun setDatePickerCalendar(value: Boolean) { viewModelScope.launch { settingsRepository.setDatePickerCalendar(value) } }
    fun setFirstDayOfWeek(value: Int) { viewModelScope.launch { settingsRepository.setFirstDayOfWeek(value) } }
    val rolloverDefault = settingsRepository.rolloverDefaultFlow.stateIn(
        viewModelScope, SharingStarted.WhileSubscribed(5000), false)
    fun setRolledLast(value: Boolean) { viewModelScope.launch { settingsRepository.setRolledLast(value) } }
    fun setRolloverDefault(value: Boolean) { viewModelScope.launch { settingsRepository.setRolloverDefault(value) } }
    val defaultDueTime = settingsRepository.defaultDueTimeFlow.stateIn(
        viewModelScope, SharingStarted.WhileSubscribed(5000), cn.super12138.todo.logic.DEFAULT_DUE_TIME_MINUTES)
    fun setDefaultDueTime(minutes: Int) {
        viewModelScope.launch { settingsRepository.setDefaultDueTime(minutes) }
    }
    val interfaceUiState: StateFlow<SettingsInterfaceUiState> = combine(
        settingsRepository.sortingMethodFlow,
        settingsRepository.textFieldAutoFocusFlow,
        settingsRepository.secureModeFlow,
        settingsRepository.hapticFeedbackFlow,
        localUiState
    ) { sortingMethod, textFieldAutoFocus, secureMode, hapticFeedback, localUiState ->
        localUiState.copy(
            sortingMethod = sortingMethod,
            textFieldAutoFocus = textFieldAutoFocus,
            secureMode = secureMode,
            hapticFeedback = hapticFeedback
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = SettingsInterfaceUiState()
    )

    fun setSortingMethod(id: Int) {
        viewModelScope.launch {
            settingsRepository.setSortingMethod(id)
        }
    }

    fun setTextFieldAutoFocus(value: Boolean) {
        viewModelScope.launch {
            settingsRepository.setTextFieldAutoFocus(value)
        }
    }

    fun setSecureMode(value: Boolean) {
        viewModelScope.launch {
            settingsRepository.setSecureMode(value)
        }
    }

    fun setHapticFeedback(value: Boolean) {
        viewModelScope.launch {
            settingsRepository.setHapticFeedback(value)
        }
    }

    fun showSortingMethodDialog() = localUiState.update { it.copy(showSortingMethodDialog = true) }
    fun hideSortingMethodDialog() = localUiState.update { it.copy(showSortingMethodDialog = false) }
}
