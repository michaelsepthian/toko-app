package httpapi

import (
	"net/http"

	"toko/backend/internal/config"
	"toko/backend/internal/dto"
	"toko/backend/internal/httpapi/handler"
	"toko/backend/internal/httpapi/middleware"
	"toko/backend/internal/httpapi/route"
	"toko/backend/internal/repository"
	"toko/backend/internal/service"
)

func New(c config.Config, store *repository.Store) http.Handler {
	api := http.NewServeMux()
	root := http.NewServeMux()

	sessions := service.NewSessionService(store, c.JWTKey)
	sessionHandler := &handler.Session{Service: sessions, CookieSecure: c.SessionCookieSecure}
	route.Session(api, root, sessionHandler, c.CORSOrigin)
	route.Health(root, &handler.Health{Service: service.NewHealthService(store)})
	route.User(api, &handler.User{Service: service.NewUserService(store)})

	catalogService := service.NewCatalogService(store)
	catalog := handler.NewCatalog(catalogService, c.ProductCacheTTL)
	route.Catalog(api, catalog)
	masters := service.NewMasterDataService(store)
	route.Product(api, &handler.Product{Service: catalogService, Master: masters, Invalidate: catalog.Invalidate})
	registerMaster[dto.NameRequest](api, "kategori", masters.Categories(), dto.Category, catalog.Invalidate)
	registerMaster[dto.NameRequest](api, "satuan", masters.Units(), dto.Unit, catalog.Invalidate)
	registerMaster[dto.ProductRequest](api, "produk", masters.Products(), dto.Product, catalog.Invalidate)
	registerMaster[dto.SourceRequest](api, "sumber-pembelian", masters.Sources(), dto.Source, catalog.Invalidate)
	registerMaster[dto.PaymentRequest](api, "metode-pembayaran", masters.Payments(), dto.Payment, catalog.Invalidate)

	route.Stock(api, &handler.Stock{Service: service.NewStockService(store)})
	route.DailySummary(api, &handler.DailySummary{Service: service.NewDailySummaryService(store)})
	route.ShoppingPlan(api, &handler.ShoppingPlan{Service: service.NewShoppingPlanService(store)})
	route.CashPurchaseNote(api, &handler.CashPurchaseNote{Service: service.NewCashPurchaseNoteService(store)})

	transactions := service.NewTransactionService(store)
	route.Sale(api, &handler.Sale{Service: transactions})
	route.Purchase(api, &handler.Purchase{Service: transactions})

	root.Handle("/api/", middleware.NewAuth(sessions).Middleware(api))
	return middleware.Wrap(root, c.CORSOrigin)
}

func registerMaster[R interface{ Input() I }, I, M, O any](mux *http.ServeMux, path string, svc service.MasterService[I, M], output func(M) O, invalidate func()) {
	route.Master(mux, path, &handler.Resource[R, I, M, O]{
		Service: svc, Output: output, Invalidate: invalidate,
	})
}
