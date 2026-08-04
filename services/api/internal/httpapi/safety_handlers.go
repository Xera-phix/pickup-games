package httpapi

import (
	"errors"
	"net/http"

	"github.com/luke/pickup-games/services/api/internal/domain"
	"github.com/luke/pickup-games/services/api/internal/store"
)

func (server *api) listBlocks(writer http.ResponseWriter, request *http.Request) {
	blocks, err := server.store.ListBlocks(request.Context(), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, map[string]any{"blocks": blocks})
}

func (server *api) blockUser(writer http.ResponseWriter, request *http.Request) {
	block, err := server.store.BlockUser(request.Context(), viewerID(request), request.PathValue("targetId"))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusCreated, block)
}

func (server *api) unblockUser(writer http.ResponseWriter, request *http.Request) {
	if err := server.store.UnblockUser(request.Context(), viewerID(request), request.PathValue("targetId")); err != nil {
		writeStoreError(writer, err)
		return
	}
	writer.WriteHeader(http.StatusNoContent)
}

func (server *api) createConductReport(writer http.ResponseWriter, request *http.Request) {
	var input domain.ConductReportInput
	if err := readJSON(request, &input); err != nil {
		writeDecodeError(writer, err)
		return
	}
	report, err := server.store.CreateConductReport(request.Context(), viewerID(request), input)
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusCreated, report)
}

func (server *api) getAccountDeletionRequest(writer http.ResponseWriter, request *http.Request) {
	deletionRequest, err := server.store.GetAccountDeletionRequest(request.Context(), viewerID(request))
	if errors.Is(err, store.ErrNotFound) {
		writeJSON(writer, http.StatusOK, nil)
		return
	}
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusOK, deletionRequest)
}

func (server *api) requestAccountDeletion(writer http.ResponseWriter, request *http.Request) {
	deletionRequest, err := server.store.RequestAccountDeletion(request.Context(), viewerID(request))
	if err != nil {
		writeStoreError(writer, err)
		return
	}
	writeJSON(writer, http.StatusAccepted, deletionRequest)
}
