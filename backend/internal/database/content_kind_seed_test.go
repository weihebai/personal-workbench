package database

import (
	"path/filepath"
	"testing"

	"personal-workbench/internal/model"
)

// 内置内容类型只在缺失时补，重复启动不能重复插入，也不能把用户改过的名称覆盖回去
func TestSeedContentKindsIdempotent(t *testing.T) {
	path := filepath.Join(t.TempDir(), "seed.db")

	db, err := Open(path)
	if err != nil {
		t.Fatalf("打开库失败: %v", err)
	}
	var count int64
	db.Model(&model.ContentKind{}).Count(&count)
	if count != 4 {
		t.Fatalf("首次启动应播种 4 条，得到 %d", count)
	}

	if err := db.Model(&model.ContentKind{}).Where("key = ?", "pitfall").Update("label", "踩坑记录").Error; err != nil {
		t.Fatalf("改名失败: %v", err)
	}
	if err := Close(db); err != nil {
		t.Fatalf("关闭库失败: %v", err)
	}

	db2, err := Open(path)
	if err != nil {
		t.Fatalf("再次打开库失败: %v", err)
	}
	t.Cleanup(func() {
		if err := Close(db2); err != nil {
			t.Errorf("关闭库失败: %v", err)
		}
	})

	db2.Model(&model.ContentKind{}).Count(&count)
	if count != 4 {
		t.Errorf("重复启动不应重复播种，得到 %d", count)
	}
	var k model.ContentKind
	if err := db2.First(&k, "key = ?", "pitfall").Error; err != nil {
		t.Fatalf("查询失败: %v", err)
	}
	if k.Label != "踩坑记录" {
		t.Errorf("用户改过的名称不应被覆盖，得到 %q", k.Label)
	}
	if !k.Builtin {
		t.Error("内置标记丢失")
	}
}
