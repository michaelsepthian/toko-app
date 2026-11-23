package service

import (
	"context"
	"toko/backend/internal/repository"
)

type HealthService struct{ store *repository.Store }

func NewHealthService(store *repository.Store) *HealthService {
	return &HealthService{store: store}
}

func (s *HealthService) Ready(ctx context.Context) error {
	return s.store.Ready(ctx)
}
